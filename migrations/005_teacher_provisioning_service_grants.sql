-- The admin-create-teacher Edge Function uses the server-only service_role key.
-- Grant only the exact columns it needs; never grant these privileges to browser roles.
-- Incident source: Supabase function_edge_logs/postgres_logs for admin-create-teacher,
-- 2026-12-05T20:06Z-20:07Z, showed permission denied on public.profiles before provisioning.
begin;

grant select (id, role, is_active) on public.profiles to service_role;
grant update (full_name, subject, department, phone_number, role, is_active, updated_at)
  on public.profiles to service_role;

grant select (user_id, login_id) on public.account_login_ids to service_role;
grant insert (user_id, login_id) on public.account_login_ids to service_role;

grant insert (actor_id, action, entity_type, entity_id, details)
  on public.audit_logs to service_role;

commit;
