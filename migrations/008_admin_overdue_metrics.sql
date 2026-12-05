-- Exact overdue obligation count for the administrative dashboard.
-- Returns one row per active teacher/task obligation with no on-time non-draft submission.
create or replace function public.admin_overdue_assignment_count()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  overdue_total integer;
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  select count(*)::integer
    into overdue_total
  from public.tasks t
  cross join public.profiles p
  left join public.task_assignees ta
    on ta.task_id = t.id and ta.user_id = p.id
  where t.is_active
    and t.due_at is not null
    and t.due_at < now()
    and p.role = 'teacher'
    and p.is_active
    and (
      (t.is_all_teachers and (t.assigned_subject is null or t.assigned_subject = p.subject))
      or (not t.is_all_teachers and ta.user_id is not null)
    )
    and not exists (
      select 1
      from public.submissions s
      where s.task_id = t.id
        and s.teacher_id = p.id
        and s.status <> 'draft'
        and coalesce(s.submitted_at, s.created_at) <= t.due_at
    );

  return coalesce(overdue_total, 0);
end;
$$;
revoke all on function public.admin_overdue_assignment_count() from public, anon;
grant execute on function public.admin_overdue_assignment_count() to authenticated;
