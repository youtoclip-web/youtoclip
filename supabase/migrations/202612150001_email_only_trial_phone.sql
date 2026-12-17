-- Email-confirmed signup and submitted-phone trial eligibility.
--
-- This migration replaces two existing SECURITY DEFINER RPC bodies only.
-- It does not add/change grants, RLS policies, triggers, or paid-plan rules.
-- Existing function signatures, owners, search_path settings, and EXECUTE ACLs
-- are preserved by CREATE OR REPLACE FUNCTION. Do not apply without review.

CREATE OR REPLACE FUNCTION public.confirm_phone_and_claim_trial(
  p_user_id uuid,
  p_phone_digest text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := p_user_id;
  result_id uuid;
  current_digest text;
BEGIN
  IF auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = uid AND email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'email confirmation required' USING errcode = '42501';
  END IF;
  IF p_phone_digest IS NULL OR p_phone_digest !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'invalid phone digest' USING errcode = '22023';
  END IF;

  SELECT phone_digest INTO current_digest
  FROM public.profiles
  WHERE user_id = uid
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'profile unavailable' USING errcode = 'P0002';
  END IF;

  SELECT id INTO result_id
  FROM public.entitlements
  WHERE user_id = uid AND plan_code = 'free_trial'
  LIMIT 1;
  IF result_id IS NOT NULL AND current_digest IS DISTINCT FROM p_phone_digest THEN
    RAISE EXCEPTION 'trial phone cannot be changed after claiming' USING errcode = '23505';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.profiles
    WHERE phone_digest = p_phone_digest AND user_id <> uid
  ) THEN
    RAISE EXCEPTION 'free trial phone is already claimed' USING errcode = '23505';
  END IF;

  -- Record only the normalized, keyed digest. Deliberately do not set
  -- profiles.phone_verified_at or auth.users.phone_confirmed_at: no SMS check
  -- has happened, so the phone number is not verified.
  UPDATE public.profiles
  SET phone_digest = p_phone_digest, updated_at = now()
  WHERE user_id = uid;

  IF result_id IS NOT NULL THEN
    RETURN result_id;
  END IF;

  INSERT INTO public.entitlements(user_id, plan_code, status)
  VALUES (uid, 'free_trial', 'active')
  RETURNING id INTO result_id;
  RETURN result_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.reserve_video_job(
  p_upload_id uuid,
  p_object_key text,
  p_name text,
  p_type text,
  p_size bigint,
  p_duration numeric,
  p_format public.output_format,
  p_clip_count integer,
  p_idempotency_key text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  uid uuid := auth.uid();
  e public.entitlements%rowtype;
  r jsonb;
  pl public.plan_catalog%rowtype;
  result_id uuid;
  max_duration integer;
  max_clips integer;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'authentication required' USING errcode = '28000';
  END IF;
  IF p_clip_count IS NULL OR p_clip_count < 1 OR p_clip_count > 15
     OR p_duration IS NULL OR p_duration <= 0
     OR p_size IS NULL OR p_size <= 0
     OR p_object_key NOT LIKE 'users/' || uid::text || '/originals/%'
     OR p_idempotency_key IS NULL OR length(p_idempotency_key) > 100 THEN
    RAISE EXCEPTION 'invalid upload';
  END IF;

  SELECT id INTO result_id
  FROM public.processing_jobs
  WHERE idempotency_key = p_idempotency_key AND user_id = uid;
  IF result_id IS NOT NULL THEN
    RETURN result_id;
  END IF;

  SELECT * INTO e
  FROM public.entitlements
  WHERE user_id = uid AND status = 'active'
    AND (expires_at IS NULL OR expires_at > now())
  ORDER BY activated_at DESC
  LIMIT 1
  FOR UPDATE;
  IF e.id IS NULL THEN
    RAISE EXCEPTION 'no active plan' USING errcode = '42501';
  END IF;

  SELECT * INTO pl
  FROM public.plan_catalog
  WHERE code = e.plan_code AND active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'plan unavailable' USING errcode = '42501';
  END IF;

  r := pl.rules;
  max_duration := nullif(r ->> 'max_video_seconds', '')::integer;
  IF e.plan_code = 'two_video_199' THEN
    IF NOT p_clip_count = ANY (ARRAY[10, 12, 15]) THEN
      RAISE EXCEPTION 'clip count not allowed';
    END IF;
  ELSE
    max_clips := nullif(r ->> 'clips_per_video', '')::integer;
    IF e.plan_code = 'free_trial' THEN
      IF max_clips IS NULL OR max_clips < 1 THEN
        RAISE EXCEPTION 'free trial clip limit is unavailable';
      END IF;
      -- Hard server-side ceiling: changing the request or catalog rule cannot
      -- make a free-trial upload reserve more than five clips.
      max_clips := least(max_clips, 5);
    END IF;
    IF max_clips IS NULL OR p_clip_count > max_clips THEN
      RAISE EXCEPTION 'clip count exceeds plan';
    END IF;
  END IF;
  IF max_duration IS NULL OR p_duration > max_duration THEN
    RAISE EXCEPTION 'duration is unavailable or exceeds plan';
  END IF;

  IF e.plan_code = 'free_trial' THEN
    -- Email confirmation is required to receive a free entitlement. The phone
    -- digest prevents a second claim for the same submitted number but does
    -- not prove control of that phone number.
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE user_id = uid AND phone_digest IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'trial phone eligibility is unavailable' USING errcode = '42501';
    END IF;
    IF e.uploads_used >= 3 OR e.clips_used + p_clip_count > 15 THEN
      RAISE EXCEPTION 'trial allowance exhausted';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.processing_jobs j
      WHERE j.entitlement_id = e.id AND j.user_id = uid
        AND (j.created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date
        AND j.status NOT IN ('failed', 'cancelled')
    ) THEN
      RAISE EXCEPTION 'one trial upload per Kolkata day';
    END IF;
    IF e.first_used_at IS NOT NULL AND e.first_used_at + interval '48 hours' <= now() THEN
      RAISE EXCEPTION 'trial expired';
    END IF;
  ELSIF e.plan_code = 'weekly_499' THEN
    IF e.uploads_used >= 14 OR e.clips_used + p_clip_count > 70 THEN
      RAISE EXCEPTION 'weekly allowance exhausted';
    END IF;
    IF (
      SELECT count(*) FROM public.processing_jobs j
      WHERE j.entitlement_id = e.id AND j.user_id = uid
        AND j.status NOT IN ('failed', 'cancelled')
        AND j.created_at > now() - interval '24 hours'
    ) >= 2 THEN
      RAISE EXCEPTION 'rolling 24-hour upload allowance exhausted';
    END IF;
  ELSIF e.plan_code = 'pass_24h' AND max_duration IS NULL THEN
    RAISE EXCEPTION '24-hour pass is not configured';
  END IF;

  INSERT INTO public.uploads(
    id, user_id, original_name, content_type, size_bytes, original_object_key,
    duration_seconds, output_format, requested_clip_count
  ) VALUES (
    p_upload_id, uid, left(p_name, 200), p_type, p_size, p_object_key,
    p_duration, p_format, p_clip_count
  );
  INSERT INTO public.processing_jobs(
    user_id, upload_id, entitlement_id, status, stage, output_format,
    requested_clip_count, idempotency_key
  ) VALUES (
    uid, p_upload_id, e.id, 'uploading', 'Uploading', p_format,
    p_clip_count, p_idempotency_key
  ) RETURNING id INTO result_id;

  -- Reserve usage atomically with job creation. worker_fail_job restores both
  -- counters for a failed job; worker_complete_job starts the 48-hour clock
  -- only after successful generation.
  UPDATE public.entitlements
  SET uploads_used = uploads_used + 1, clips_used = clips_used + p_clip_count
  WHERE id = e.id;
  INSERT INTO public.usage_events(
    user_id, entitlement_id, job_id, event_type, uploads_delta, clips_delta, idempotency_key
  ) VALUES (
    uid, e.id, result_id, 'reserved', 1, p_clip_count, 'reserve:' || result_id::text
  );
  INSERT INTO public.storage_objects(user_id, upload_id, object_key, kind, size_bytes)
  VALUES (uid, p_upload_id, p_object_key, 'original', p_size);
  RETURN result_id;
END;
$$;
