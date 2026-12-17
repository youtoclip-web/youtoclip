create extension if not exists pgcrypto with schema extensions;
create type public.plan_code as enum ('free_trial','pass_24h','two_video_199','weekly_499');
create type public.output_format as enum ('captions','split_70_30');
create type public.job_status as enum ('uploading','queued','preparing','transcribing','selecting_moments','rendering','finalizing','ready','failed','cancelled');

create table public.profiles(user_id uuid primary key references auth.users(id) on delete cascade, display_name text, phone_verified_at timestamptz, phone_digest text unique, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.plan_catalog(code public.plan_code primary key, price_inr integer not null check(price_inr>=0), active boolean not null default false, purchasable boolean not null default false, rules jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
insert into public.plan_catalog(code,price_inr,active,purchasable,rules) values
('free_trial',0,true,false,'{"uploads_total":3,"uploads_per_kolkata_day":1,"max_video_seconds":900,"clips_per_video":5,"clips_total":15,"expiry_seconds_after_first_success":172800,"ads":true}'),
('pass_24h',49,false,false,'{"valid_seconds":86400,"clips_per_video":5,"max_video_seconds":null,"ads":true}'),
('two_video_199',199,false,false,'{"uploads_total":2,"clips_per_video_options":[10,12,15],"max_video_seconds":1800,"expires_after_days":null}'),
('weekly_499',499,true,true,'{"valid_seconds":604800,"uploads_per_rolling_24h":2,"uploads_total":14,"max_video_seconds":1800,"clips_per_video":5,"clips_total":70,"ads":false}') on conflict(code) do nothing;

create table public.entitlements(id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade, plan_code public.plan_code not null references public.plan_catalog(code), status text not null default 'active' check(status in ('active','expired','revoked','pending')), activated_at timestamptz not null default now(), expires_at timestamptz, uploads_used integer not null default 0 check(uploads_used>=0), clips_used integer not null default 0 check(clips_used>=0), first_used_at timestamptz, source_payment_id uuid, created_at timestamptz not null default now());
create unique index entitlements_one_free_trial_per_user_idx on public.entitlements(user_id) where plan_code='free_trial';
create index entitlements_user_active_idx on public.entitlements(user_id,status,activated_at desc);
create table public.payments(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,plan_code public.plan_code not null references public.plan_catalog(code),amount_inr integer not null check(amount_inr>0),currency text not null default 'INR',status text not null check(status in ('created','pending','failed','paid','refunded')),razorpay_order_id text unique,razorpay_payment_id text unique,razorpay_signature text,idempotency_key text not null unique,entitlement_id uuid references public.entitlements(id),failure_code text,created_at timestamptz not null default now(),updated_at timestamptz not null default now());
create table public.uploads(id uuid primary key,user_id uuid not null references auth.users(id) on delete cascade,original_name text not null,content_type text not null,size_bytes bigint not null check(size_bytes>0),original_object_key text not null unique,multipart_upload_id text,upload_status text not null default 'initiated' check(upload_status in ('initiated','uploading','uploaded','processing','complete','failed','deleted')),duration_seconds numeric,output_format public.output_format,requested_clip_count integer,created_at timestamptz not null default now(),completed_at timestamptz);
create index uploads_user_recent_idx on public.uploads(user_id,created_at desc);
create table public.processing_jobs(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,upload_id uuid not null unique references public.uploads(id) on delete cascade,entitlement_id uuid not null references public.entitlements(id),status public.job_status not null default 'uploading',stage text not null default 'Uploading',progress smallint not null default 0 check(progress between 0 and 100),output_format public.output_format not null,requested_clip_count integer not null check(requested_clip_count between 1 and 15),attempts integer not null default 0,worker_lock_until timestamptz,idempotency_key text not null unique,error_code text,error_message text,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),finished_at timestamptz);
create index jobs_queue_idx on public.processing_jobs(status,created_at) where status in ('queued','preparing','transcribing','selecting_moments','rendering','finalizing');
create index jobs_user_recent_idx on public.processing_jobs(user_id,created_at desc);
create table public.generated_clips(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,job_id uuid not null references public.processing_jobs(id) on delete cascade,object_key text not null unique,title text not null,start_seconds numeric not null,end_seconds numeric not null check(end_seconds>start_seconds),duration_seconds numeric not null check(duration_seconds<=60),transcript text,captions boolean not null default false,size_bytes bigint,created_at timestamptz not null default now(),download_expires_at timestamptz not null,deleted_at timestamptz);
create index clips_user_job_idx on public.generated_clips(user_id,job_id,created_at);
create index clips_expiry_idx on public.generated_clips(download_expires_at) where deleted_at is null;
create table public.storage_objects(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,upload_id uuid references public.uploads(id) on delete cascade,job_id uuid references public.processing_jobs(id) on delete cascade,object_key text not null unique,kind text not null check(kind in ('original','clip','temporary')),size_bytes bigint,retention_until timestamptz,deleted_at timestamptz,created_at timestamptz not null default now());
create table public.usage_events(id uuid primary key default gen_random_uuid(),user_id uuid not null references auth.users(id) on delete cascade,entitlement_id uuid not null references public.entitlements(id),job_id uuid references public.processing_jobs(id) on delete set null,event_type text not null check(event_type in ('reserved','consumed','restored','expired')),uploads_delta integer not null default 0,clips_delta integer not null default 0,created_at timestamptz not null default now(),idempotency_key text not null unique);
create table public.cleanup_queue(id uuid primary key default gen_random_uuid(),object_key text not null unique,user_id uuid not null references auth.users(id) on delete cascade,delete_after timestamptz not null,attempts integer not null default 0,last_error text,lock_until timestamptz,completed_at timestamptz,created_at timestamptz not null default now());
create index cleanup_due_idx on public.cleanup_queue(delete_after) where completed_at is null;
create table public.admin_users(user_id uuid primary key references auth.users(id) on delete cascade,created_at timestamptz not null default now());
create table public.ad_config(id boolean primary key default true check(id),enabled boolean not null default true,provider text,publisher_id text,slot_ids jsonb not null default '{}'::jsonb,updated_at timestamptz not null default now());
insert into public.ad_config(id) values(true) on conflict do nothing;

create or replace function public.create_profile_for_user() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$ begin insert into public.profiles(user_id,display_name) values(new.id,coalesce(new.raw_user_meta_data->>'name','')) on conflict(user_id) do nothing; return new; end; $$;
create trigger auth_user_profile after insert on auth.users for each row execute function public.create_profile_for_user();

create or replace function public.confirm_phone_and_claim_trial(p_user_id uuid,p_phone_digest text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=p_user_id; result_id uuid;
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 if not exists(select 1 from auth.users where id=uid and phone_confirmed_at is not null) then raise exception 'verified phone required' using errcode='42501'; end if;
 if p_phone_digest is null or p_phone_digest !~ '^[0-9a-f]{64}$' then raise exception 'invalid phone digest' using errcode='22023'; end if;
 if exists(select 1 from public.profiles p join public.entitlements e on e.user_id=p.user_id where p.phone_digest=p_phone_digest and e.plan_code='free_trial' and p.user_id<>uid) then raise exception 'free trial already used by this mobile number' using errcode='23505'; end if;
 update public.profiles set phone_verified_at=now(),phone_digest=p_phone_digest,updated_at=now() where user_id=uid;
 select id into result_id from public.entitlements where user_id=uid and plan_code='free_trial' limit 1;
 if result_id is not null then return result_id; end if;
 insert into public.entitlements(user_id,plan_code,status) values(uid,'free_trial','active') on conflict (user_id) where plan_code='free_trial' do nothing returning id into result_id;
 if result_id is null then select id into result_id from public.entitlements where user_id=uid and plan_code='free_trial' limit 1; end if;
 return result_id;
end $$;

create or replace function public.reserve_video_job(p_upload_id uuid,p_object_key text,p_name text,p_type text,p_size bigint,p_duration numeric,p_format public.output_format,p_clip_count integer,p_idempotency_key text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); e public.entitlements%rowtype; r jsonb; pl public.plan_catalog%rowtype; result_id uuid; max_duration integer; max_clips integer;
begin
 if uid is null then raise exception 'authentication required' using errcode='28000'; end if;
 if p_clip_count<1 or p_clip_count>15 or p_duration<=0 or p_size<=0 or p_object_key not like 'users/'||uid::text||'/originals/%' then raise exception 'invalid upload'; end if;
 select id into result_id from public.processing_jobs where idempotency_key=p_idempotency_key and user_id=uid;
 if result_id is not null then return result_id; end if;
 select * into e from public.entitlements where user_id=uid and status='active' and (expires_at is null or expires_at>now()) order by activated_at desc limit 1 for update;
 if e.id is null then raise exception 'no active plan' using errcode='42501'; end if;
 select * into pl from public.plan_catalog where code=e.plan_code and active=true;
 if not found then raise exception 'plan unavailable' using errcode='42501'; end if;
 r:=pl.rules; max_duration:=nullif(r->>'max_video_seconds','')::integer;
 if e.plan_code='two_video_199' then if not p_clip_count=any(array[10,12,15]) then raise exception 'clip count not allowed'; end if;
 else max_clips:=nullif(r->>'clips_per_video','')::integer; if max_clips is null or p_clip_count>max_clips then raise exception 'clip count exceeds plan'; end if; end if;
 if max_duration is null or p_duration>max_duration then raise exception 'duration is unavailable or exceeds plan'; end if;
 if e.plan_code='free_trial' then
  if not exists(select 1 from public.profiles where user_id=uid and phone_verified_at is not null and phone_digest is not null) then raise exception 'verified phone required' using errcode='42501'; end if;
  if e.uploads_used>=3 or e.clips_used+p_clip_count>15 then raise exception 'trial allowance exhausted'; end if;
  if exists(select 1 from public.processing_jobs j where j.entitlement_id=e.id and j.user_id=uid and (j.created_at at time zone 'Asia/Kolkata')::date=(now() at time zone 'Asia/Kolkata')::date and j.status not in ('failed','cancelled')) then raise exception 'one trial upload per Kolkata day'; end if;
  if e.first_used_at is not null and e.first_used_at+interval '48 hours'<=now() then raise exception 'trial expired'; end if;
 elsif e.plan_code='weekly_499' then
  if e.uploads_used>=14 or e.clips_used+p_clip_count>70 then raise exception 'weekly allowance exhausted'; end if;
  if (select count(*) from public.processing_jobs j where j.entitlement_id=e.id and j.user_id=uid and j.status not in ('failed','cancelled') and j.created_at>now()-interval '24 hours')>=2 then raise exception 'rolling 24-hour upload allowance exhausted'; end if;
 elsif e.plan_code='pass_24h' and max_duration is null then raise exception '24-hour pass is not configured';
 end if;
 insert into public.uploads(id,user_id,original_name,content_type,size_bytes,original_object_key,duration_seconds,output_format,requested_clip_count) values(p_upload_id,uid,left(p_name,200),p_type,p_size,p_object_key,p_duration,p_format,p_clip_count);
 insert into public.processing_jobs(user_id,upload_id,entitlement_id,status,stage,output_format,requested_clip_count,idempotency_key) values(uid,p_upload_id,e.id,'uploading','Uploading',p_format,p_clip_count,p_idempotency_key) returning id into result_id;
 update public.entitlements set uploads_used=uploads_used+1,clips_used=clips_used+p_clip_count where id=e.id;
 insert into public.usage_events(user_id,entitlement_id,job_id,event_type,uploads_delta,clips_delta,idempotency_key) values(uid,e.id,result_id,'reserved',1,p_clip_count,'reserve:'||result_id::text);
 insert into public.storage_objects(user_id,upload_id,object_key,kind,size_bytes) values(uid,p_upload_id,p_object_key,'original',p_size);
 return result_id;
end $$;

create or replace function public.worker_fail_job(p_job_id uuid,p_code text,p_message text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.processing_jobs%rowtype;
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 select * into j from public.processing_jobs where id=p_job_id for update;
 if not found or j.status in ('ready','failed','cancelled') then return; end if;
 update public.processing_jobs set status='failed',stage='Failed',progress=0,error_code=p_code,error_message=left(p_message,400),finished_at=now(),updated_at=now() where id=p_job_id;
 update public.uploads set upload_status='failed' where id=j.upload_id;
 if not exists(select 1 from public.usage_events where idempotency_key='restore:'||j.id::text) then
  update public.entitlements set uploads_used=greatest(0,uploads_used-1),clips_used=greatest(0,clips_used-j.requested_clip_count) where id=j.entitlement_id;
  insert into public.usage_events(user_id,entitlement_id,job_id,event_type,uploads_delta,clips_delta,idempotency_key) values(j.user_id,j.entitlement_id,j.id,'restored',-1,-j.requested_clip_count,'restore:'||j.id::text);
 end if;
end $$;
create or replace function public.worker_set_job_stage(p_job_id uuid,p_status public.job_status,p_stage text,p_progress smallint) returns void language plpgsql security definer set search_path=public,pg_temp as $$ begin if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if; update public.processing_jobs set status=p_status,stage=left(p_stage,80),progress=greatest(0,least(99,p_progress)),updated_at=now() where id=p_job_id and status not in ('ready','failed','cancelled'); end $$;
create or replace function public.worker_complete_job(p_job_id uuid,p_clip_rows jsonb) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.processing_jobs%rowtype; c jsonb; expiry timestamptz:=now()+interval '10 minutes';
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 select * into j from public.processing_jobs where id=p_job_id for update;
 if not found or j.status in ('ready','failed','cancelled') then return; end if;
 if jsonb_typeof(p_clip_rows)<>'array' or jsonb_array_length(p_clip_rows)<1 or jsonb_array_length(p_clip_rows)>j.requested_clip_count then raise exception 'invalid clip set'; end if;
 for c in select value from jsonb_array_elements(p_clip_rows) loop
  if (c->>'duration_seconds')::numeric>60 then raise exception 'clip exceeds maximum duration'; end if;
  insert into public.generated_clips(user_id,job_id,object_key,title,start_seconds,end_seconds,duration_seconds,transcript,captions,size_bytes,download_expires_at) values(j.user_id,j.id,c->>'object_key',left(coalesce(c->>'title','Clip'),120),(c->>'start_seconds')::numeric,(c->>'end_seconds')::numeric,(c->>'duration_seconds')::numeric,c->>'transcript',(c->>'captions')::boolean,nullif(c->>'size_bytes','')::bigint,expiry) on conflict(object_key) do nothing;
  insert into public.storage_objects(user_id,job_id,object_key,kind,size_bytes,retention_until) values(j.user_id,j.id,c->>'object_key','clip',nullif(c->>'size_bytes','')::bigint,expiry) on conflict(object_key) do nothing;
  insert into public.cleanup_queue(object_key,user_id,delete_after) values(c->>'object_key',j.user_id,expiry) on conflict(object_key) do nothing;
 end loop;
 update public.processing_jobs set status='ready',stage='Ready to download',progress=100,finished_at=now(),updated_at=now() where id=j.id;
 update public.uploads set upload_status='complete',completed_at=now() where id=j.upload_id;
 update public.entitlements set first_used_at=coalesce(first_used_at,now()),expires_at=case when plan_code='free_trial' then coalesce(expires_at,now()+interval '48 hours') when plan_code='pass_24h' then coalesce(expires_at,activated_at+interval '24 hours') when plan_code='weekly_499' then coalesce(expires_at,activated_at+interval '7 days') else expires_at end where id=j.entitlement_id;
 insert into public.usage_events(user_id,entitlement_id,job_id,event_type,uploads_delta,clips_delta,idempotency_key) values(j.user_id,j.entitlement_id,j.id,'consumed',0,0,'consume:'||j.id::text) on conflict(idempotency_key) do nothing;
end $$;
create or replace function public.worker_claim_next_job() returns setof public.processing_jobs language plpgsql security definer set search_path=public,pg_temp as $$ begin if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if; return query update public.processing_jobs j set worker_lock_until=now()+interval '2 hours',updated_at=now(),attempts=attempts+1 where j.id=(select q.id from public.processing_jobs q where q.status in ('queued','preparing','transcribing','selecting_moments','rendering','finalizing') and (q.worker_lock_until is null or q.worker_lock_until<now()) and q.attempts<3 order by q.created_at limit 1 for update skip locked) returning j.*; end $$;
create or replace function public.worker_due_cleanup(p_limit integer default 100) returns table(object_key text,queue_id uuid) language plpgsql security definer set search_path=public,pg_temp as $$ begin if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if; return query select c.object_key,c.id from public.cleanup_queue c where c.completed_at is null and c.delete_after<=now() order by c.delete_after limit greatest(1,least(p_limit,500)) for update skip locked; end $$;
create or replace function public.worker_mark_cleanup(p_queue_id uuid,p_error text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$ declare k text; begin if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if; select object_key into k from public.cleanup_queue where id=p_queue_id; update public.cleanup_queue set attempts=attempts+1,last_error=left(p_error,400),completed_at=case when p_error is null then now() else null end where id=p_queue_id; if p_error is null then update public.generated_clips set deleted_at=now() where object_key=k; update public.storage_objects set deleted_at=now() where object_key=k; end if; end $$;

alter table public.profiles enable row level security;
alter table public.plan_catalog enable row level security;
alter table public.entitlements enable row level security;
alter table public.payments enable row level security;
alter table public.uploads enable row level security;
alter table public.processing_jobs enable row level security;
alter table public.generated_clips enable row level security;
alter table public.storage_objects enable row level security;
alter table public.usage_events enable row level security;
alter table public.cleanup_queue enable row level security;
alter table public.admin_users enable row level security;
alter table public.ad_config enable row level security;
create policy profile_owner_read on public.profiles for select using(user_id=auth.uid());
create policy profile_owner_update on public.profiles for update using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy plan_catalog_active_read on public.plan_catalog for select using(active=true);
create policy entitlement_owner_read on public.entitlements for select using(user_id=auth.uid());
create policy payment_owner_read on public.payments for select using(user_id=auth.uid());
create policy upload_owner_read on public.uploads for select using(user_id=auth.uid());
create policy upload_owner_update on public.uploads for update using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy job_owner_read on public.processing_jobs for select using(user_id=auth.uid());
create policy clips_owner_read on public.generated_clips for select using(user_id=auth.uid() and deleted_at is null and download_expires_at>now());
create policy storage_owner_read on public.storage_objects for select using(user_id=auth.uid());
create policy usage_owner_read on public.usage_events for select using(user_id=auth.uid());
create policy admin_owner_read on public.admin_users for select using(user_id=auth.uid());
create policy ad_config_blocked on public.ad_config for select using(false);
revoke all on all tables in schema public from anon,authenticated;
grant select on public.plan_catalog to anon,authenticated;
grant select on public.profiles,public.entitlements,public.payments,public.uploads,public.processing_jobs,public.generated_clips,public.storage_objects,public.usage_events,public.admin_users to authenticated;
grant update(display_name) on public.profiles to authenticated;
revoke update on public.uploads from authenticated;
revoke all on function public.confirm_phone_and_claim_trial(uuid,text),public.reserve_video_job(uuid,text,text,text,bigint,numeric,public.output_format,integer,text) from public,anon;
grant execute on function public.confirm_phone_and_claim_trial(uuid,text) to service_role;
grant execute on function public.reserve_video_job(uuid,text,text,text,bigint,numeric,public.output_format,integer,text) to authenticated;
revoke all on function public.worker_fail_job(uuid,text,text),public.worker_set_job_stage(uuid,public.job_status,text,smallint),public.worker_complete_job(uuid,jsonb),public.worker_claim_next_job(),public.worker_due_cleanup(integer),public.worker_mark_cleanup(uuid,text) from public,anon,authenticated;
grant execute on function public.worker_fail_job(uuid,text,text),public.worker_set_job_stage(uuid,public.job_status,text,smallint),public.worker_complete_job(uuid,jsonb),public.worker_claim_next_job(),public.worker_due_cleanup(integer),public.worker_mark_cleanup(uuid,text) to service_role;

