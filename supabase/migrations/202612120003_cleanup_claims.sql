alter table public.cleanup_queue add column if not exists lock_until timestamptz;
create or replace function public.worker_due_cleanup(p_limit integer default 100) returns table(object_key text,queue_id uuid) language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 return query with due as (
  select c.id from public.cleanup_queue c where c.completed_at is null and c.delete_after<=now() and (c.lock_until is null or c.lock_until<now()) order by c.delete_after limit greatest(1,least(p_limit,500)) for update skip locked
 ) update public.cleanup_queue c set lock_until=now()+interval '5 minutes' from due where c.id=due.id returning c.object_key,c.id;
end $$;
create or replace function public.worker_mark_cleanup(p_queue_id uuid,p_error text default null) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare k text;
begin
 if auth.role()<>'service_role' then raise exception 'service role required' using errcode='42501'; end if;
 select object_key into k from public.cleanup_queue where id=p_queue_id;
 update public.cleanup_queue set attempts=attempts+1,last_error=left(p_error,400),lock_until=case when p_error is null then null else now()+make_interval(mins=>least(60,power(2,least(attempts,6))::integer)) end,completed_at=case when p_error is null then now() else null end where id=p_queue_id;
 if p_error is null then update public.generated_clips set deleted_at=now() where object_key=k; update public.storage_objects set deleted_at=now() where object_key=k; end if;
end $$;
revoke all on function public.worker_due_cleanup(integer),public.worker_mark_cleanup(uuid,text) from public,anon,authenticated;
grant execute on function public.worker_due_cleanup(integer),public.worker_mark_cleanup(uuid,text) to service_role;

