create table public.admin_audit_logs(id uuid primary key default gen_random_uuid(),admin_user_id uuid not null references auth.users(id),action text not null,entity_type text not null,entity_id text,reason text not null,details jsonb not null default '{}'::jsonb,created_at timestamptz not null default now());
create index admin_audit_recent_idx on public.admin_audit_logs(created_at desc);
alter table public.admin_audit_logs enable row level security;
revoke all on public.admin_audit_logs from anon,authenticated;

