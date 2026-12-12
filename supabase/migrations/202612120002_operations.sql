create table public.rate_limit_windows(bucket_hash text primary key,hits integer not null,window_started_at timestamptz not null,updated_at timestamptz not null default now());
alter table public.rate_limit_windows enable row level security;
revoke all on public.rate_limit_windows from anon,authenticated;

create or replace function public.check_rate_limit(p_bucket_hash text,p_max_hits integer,p_window_seconds integer) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare existing public.rate_limit_windows%rowtype; t timestamptz:=clock_timestamp();
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 if length(p_bucket_hash)<32 or p_max_hits<1 or p_window_seconds<1 then raise exception 'invalid rate limit parameters'; end if;
 select * into existing from public.rate_limit_windows where bucket_hash=p_bucket_hash for update;
 if not found then insert into public.rate_limit_windows(bucket_hash,hits,window_started_at,updated_at) values(p_bucket_hash,1,t,t); return true; end if;
 if existing.window_started_at+make_interval(secs=>p_window_seconds)<=t then update public.rate_limit_windows set hits=1,window_started_at=t,updated_at=t where bucket_hash=p_bucket_hash; return true; end if;
 update public.rate_limit_windows set hits=hits+1,updated_at=t where bucket_hash=p_bucket_hash;
 if existing.hits>=p_max_hits then return false; end if;
 return true;
end $$;

create or replace function public.worker_retry_job(p_job_id uuid,p_error text) returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 update public.processing_jobs set status='queued',stage='Retrying after a processing error',progress=3,worker_lock_until=null,error_code='RETRY_PENDING',error_message=left(p_error,400),updated_at=now() where id=p_job_id and status not in ('ready','failed','cancelled') and attempts<3;
end $$;

create or replace function public.activate_paid_payment(p_payment_id uuid,p_razorpay_payment_id text) returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare p public.payments%rowtype; e uuid;
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 select * into p from public.payments where id=p_payment_id for update;
 if not found then raise exception 'payment not found'; end if;
 if p.status='paid' and p.entitlement_id is not null then return p.entitlement_id; end if;
 if p.status not in ('created','pending') then raise exception 'payment cannot be activated from current state'; end if;
 update public.payments set status='paid',razorpay_payment_id=p_razorpay_payment_id,updated_at=now() where id=p.id;
 insert into public.entitlements(user_id,plan_code,status,activated_at,expires_at,source_payment_id)
 values(p.user_id,p.plan_code,'active',now(),case when p.plan_code='pass_24h' then now()+interval '24 hours' when p.plan_code='weekly_499' then now()+interval '7 days' else null end,p.id) returning id into e;
 update public.payments set entitlement_id=e where id=p.id;
 return e;
end $$;

revoke all on function public.check_rate_limit(text,integer,integer),public.worker_retry_job(uuid,text),public.activate_paid_payment(uuid,text) from public,anon,authenticated;
grant execute on function public.check_rate_limit(text,integer,integer),public.worker_retry_job(uuid,text),public.activate_paid_payment(uuid,text) to service_role;
revoke all on public.rate_limit_windows from anon,authenticated;

