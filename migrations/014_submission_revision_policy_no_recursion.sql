-- Avoid recursive RLS evaluation when a teacher creates a submission.
-- The previous INSERT policy queried public.submissions directly to validate
-- revision_of, causing PostgreSQL to recursively re-enter the same policy.
-- This narrowly scoped SECURITY DEFINER helper checks only the caller's own
-- eligible parent submission and keeps the revision constraints intact.
begin;

create or replace function public.teacher_can_create_revision(
  p_revision_of uuid,
  p_service_id uuid,
  p_task_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.submissions parent
    where parent.id = p_revision_of
      and parent.teacher_id = (select auth.uid())
      and parent.status = 'needs_revision'
      and parent.service_id = p_service_id
      and parent.task_id is not distinct from p_task_id
  );
$$;

revoke all on function public.teacher_can_create_revision(uuid, uuid, uuid) from public, anon;
grant execute on function public.teacher_can_create_revision(uuid, uuid, uuid) to authenticated;

alter policy submissions_insert_owner on public.submissions
  with check (
    public.is_active_user()
    and teacher_id = (select auth.uid())
    and status in ('draft', 'submitted')
    and (task_id is null or public.teacher_can_access_task(task_id, (select auth.uid())))
    and (
      revision_of is null
      or public.teacher_can_create_revision(revision_of, service_id, task_id)
    )
  );

commit;
