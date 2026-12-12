alter table public.entitlements add constraint entitlements_source_payment_fk foreign key(source_payment_id) references public.payments(id) on delete set null;
create or replace function public.sync_clip_storage_retention() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.storage_objects(user_id,job_id,object_key,kind,retention_until) values(new.user_id,new.job_id,new.object_key,'clip',new.download_expires_at) on conflict(object_key) do nothing;
 update public.storage_objects set retention_until=new.download_expires_at,kind='clip',deleted_at=null where object_key=new.object_key;
 return new;
end $$;
create trigger generated_clip_storage_retention after insert on public.generated_clips for each row execute function public.sync_clip_storage_retention();
revoke all on function public.sync_clip_storage_retention() from public,anon,authenticated;

