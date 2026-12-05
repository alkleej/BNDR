-- Teacher workflow alignment: safe access to assigned historical tasks and a database-enforced curriculum-plan cap.
-- Additive and non-destructive: no accounts, tasks, submissions, files, or history are removed.
begin;

create or replace function public.teacher_can_view_task_history(p_task_id uuid, p_teacher_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.tasks t
    join public.profiles p on p.id = p_teacher_id
    where t.id = p_task_id
      and (p_teacher_id = (select auth.uid()) or public.is_admin())
      and p.role = 'teacher'
      and p.is_active
      and (
        (t.is_all_teachers and (t.assigned_subject is null or t.assigned_subject = p.subject))
        or exists (
          select 1
          from public.task_assignees ta
          where ta.task_id = t.id and ta.user_id = p.id
        )
      )
  );
$$;
revoke all on function public.teacher_can_view_task_history(uuid, uuid) from public, anon;
grant execute on function public.teacher_can_view_task_history(uuid, uuid) to authenticated;

drop policy if exists tasks_read_active_or_admin on public.tasks;
create policy tasks_read_active_or_admin
  on public.tasks for select to authenticated
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'teacher' and p.is_active
      )
      and public.teacher_can_view_task_history(id, (select auth.uid()))
    )
  );

create or replace function public.enforce_curriculum_plan_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  service_slug text;
  existing_plan_count integer;
begin
  if new.revision_of is not null then
    return new;
  end if;

  select s.slug into service_slug
  from public.services s
  where s.id = new.service_id;

  if service_slug <> 'curriculum-plans' then
    return new;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(new.teacher_id::text || ':' || new.service_id::text, 0));

  select count(*) into existing_plan_count
  from public.submissions s
  where s.teacher_id = new.teacher_id
    and s.service_id = new.service_id
    and s.revision_of is null;

  if existing_plan_count >= 3 then
    raise exception 'curriculum_plan_limit_reached' using errcode = '23514';
  end if;

  return new;
end;
$$;
revoke all on function public.enforce_curriculum_plan_limit() from public, anon, authenticated;
drop trigger if exists submissions_curriculum_plan_limit on public.submissions;
create trigger submissions_curriculum_plan_limit
  before insert on public.submissions
  for each row execute function public.enforce_curriculum_plan_limit();

commit;
