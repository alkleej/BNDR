-- Administrative dashboard improvements: targeted assignments, linked submissions, and revision chains.
-- Additive only: preserve all existing accounts, submissions, files, tasks, and audit rows.
begin;

alter table public.tasks
  add column if not exists service_id uuid references public.services(id) on delete set null,
  add column if not exists is_all_teachers boolean not null default true;

alter table public.submissions
  add column if not exists task_id uuid references public.tasks(id) on delete set null,
  add column if not exists revision_of uuid references public.submissions(id) on delete set null;

create index if not exists tasks_service_due_idx
  on public.tasks (service_id, due_at desc);
create index if not exists submissions_task_teacher_idx
  on public.submissions (task_id, teacher_id, submitted_at desc);
create index if not exists submissions_revision_idx
  on public.submissions (revision_of, created_at asc);

create table if not exists public.task_assignees (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  assigned_at timestamptz not null default now(),
  primary key (task_id, user_id)
);
create index if not exists task_assignees_user_idx
  on public.task_assignees (user_id, task_id);

alter table public.task_assignees enable row level security;
revoke all on public.task_assignees from anon, authenticated;
grant select on public.task_assignees to authenticated;
drop policy if exists task_assignees_read_self_or_admin on public.task_assignees;
create policy task_assignees_read_self_or_admin
  on public.task_assignees for select to authenticated
  using (public.is_active_user() and (public.is_admin() or user_id = (select auth.uid())));

-- Product roles are admin and teacher. Keep legacy supervisor rows/schema intact,
-- but remove supervisor-level privileges from the live policies and helper predicates.
create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin();
$$;
revoke all on function public.is_staff() from public, anon;
grant execute on function public.is_staff() to authenticated;

create or replace function public.can_review_teacher(p_teacher_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin();
$$;
revoke all on function public.can_review_teacher(uuid) from public, anon;
grant execute on function public.can_review_teacher(uuid) to authenticated;

alter policy profiles_read_self_or_admin_or_subject_supervisor on public.profiles
  using (id = (select auth.uid()) or public.is_admin());

alter policy submissions_read_owner_or_reviewer on public.submissions
  using ((teacher_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());

alter policy visits_read_authorized on public.visits
  using (
    public.is_active_user()
    and (teacher_id = (select auth.uid()) or public.can_review_teacher(coalesce(teacher_id, '00000000-0000-0000-0000-000000000000'::uuid)))
  );

create or replace function public.teacher_can_access_task(p_task_id uuid, p_teacher_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
    from public.tasks t
    join public.profiles p on p.id = p_teacher_id
    where t.id = p_task_id
      and t.is_active
      and p.role = 'teacher'
      and p.is_active
      and (
        (t.is_all_teachers and (t.assigned_subject is null or t.assigned_subject = p.subject))
        or exists (
          select 1 from public.task_assignees ta
          where ta.task_id = t.id and ta.user_id = p.id
        )
      )
  );
$$;
revoke all on function public.teacher_can_access_task(uuid,uuid) from public, anon;
grant execute on function public.teacher_can_access_task(uuid,uuid) to authenticated;

alter policy tasks_read_active_or_admin on public.tasks
  using (
    public.is_admin()
    or (
      public.is_active_user()
      and is_active
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'teacher'
      )
      and (
        (is_all_teachers and (assigned_subject is null or exists (
          select 1 from public.profiles p
          where p.id = (select auth.uid()) and p.role = 'teacher' and p.subject = tasks.assigned_subject
        )))
        or exists (
          select 1 from public.task_assignees ta
          where ta.task_id = tasks.id and ta.user_id = (select auth.uid())
        )
      )
    )
  );

-- Students may acknowledge only active assignments visible to their own teacher account.
alter policy task_ack_insert_self on public.task_acknowledgements
  with check (
    public.is_active_user()
    and user_id = (select auth.uid())
    and public.teacher_can_access_task(task_id, (select auth.uid()))
  );
alter policy task_ack_update_self on public.task_acknowledgements
  using (public.is_active_user() and user_id = (select auth.uid()))
  with check (
    public.is_active_user()
    and user_id = (select auth.uid())
    and public.teacher_can_access_task(task_id, (select auth.uid()))
  );

-- Link a submission only to an assignment visible to that teacher; a revision must keep
-- the same service/assignment and point to that teacher's still-requested revision.
alter policy submissions_insert_owner on public.submissions
  with check (
    public.is_active_user()
    and teacher_id = (select auth.uid())
    and status in ('draft','submitted')
    and (task_id is null or public.teacher_can_access_task(task_id, (select auth.uid())))
    and (
      revision_of is null
      or exists (
        select 1 from public.submissions parent
        where parent.id = submissions.revision_of
          and parent.teacher_id = (select auth.uid())
          and parent.status = 'needs_revision'
          and parent.service_id = submissions.service_id
          and parent.task_id is not distinct from submissions.task_id
      )
    )
  );

-- Assignment writes are performed atomically through the admin-only RPCs below.
revoke insert, update, delete on public.tasks from authenticated;
grant select on public.tasks to authenticated;

create or replace function public.admin_create_task(
  p_title text,
  p_description text,
  p_service_id uuid,
  p_due_at timestamptz,
  p_is_all_teachers boolean,
  p_teacher_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_task_id uuid;
  clean_title text := nullif(btrim(coalesce(p_title, '')), '');
  clean_description text := btrim(coalesce(p_description, ''));
  recipients uuid[] := coalesce(p_teacher_ids, '{}'::uuid[]);
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if clean_title is null or length(clean_title) > 160 or p_due_at is null or p_due_at <= now() then
    raise exception 'invalid_task_details' using errcode = '22023';
  end if;
  if p_is_all_teachers is null then
    raise exception 'invalid_task_audience' using errcode = '22023';
  end if;
  if p_service_id is not null and not exists (
    select 1 from public.services s where s.id = p_service_id and s.is_active
  ) then
    raise exception 'invalid_task_service' using errcode = '22023';
  end if;
  if not p_is_all_teachers and cardinality(recipients) = 0 then
    raise exception 'task_recipients_required' using errcode = '22023';
  end if;
  if not p_is_all_teachers and exists (
    select 1 from unnest(recipients) requested(user_id)
    where not exists (
      select 1 from public.profiles p
      where p.id = requested.user_id and p.role = 'teacher' and p.is_active
    )
  ) then
    raise exception 'invalid_task_recipient' using errcode = '22023';
  end if;

  insert into public.tasks (title, description, service_id, due_at, is_all_teachers, is_active, created_by)
  values (clean_title, clean_description, p_service_id, p_due_at, p_is_all_teachers, true, auth.uid())
  returning id into created_task_id;

  if not p_is_all_teachers then
    insert into public.task_assignees (task_id, user_id)
    select created_task_id, requested.user_id
    from (select distinct unnest(recipients) as user_id) requested;
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'task_created',
    'task',
    created_task_id,
    jsonb_build_object(
      'title', clean_title,
      'due_at', p_due_at,
      'service_id', p_service_id,
      'is_all_teachers', p_is_all_teachers,
      'assigned_teacher_count', case when p_is_all_teachers then null else cardinality(recipients) end
    )
  );
  return created_task_id;
end;
$$;
revoke all on function public.admin_create_task(text,text,uuid,timestamptz,boolean,uuid[]) from public, anon;
grant execute on function public.admin_create_task(text,text,uuid,timestamptz,boolean,uuid[]) to authenticated;

create or replace function public.admin_set_task_active(p_task_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  task_title text;
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_task_id is null or p_is_active is null then
    raise exception 'invalid_task_status' using errcode = '22023';
  end if;
  update public.tasks
    set is_active = p_is_active
    where id = p_task_id
    returning title into task_title;
  if task_title is null then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case when p_is_active then 'task_activated' else 'task_deactivated' end,
    'task',
    p_task_id,
    jsonb_build_object('title', task_title, 'is_active', p_is_active)
  );
end;
$$;
revoke all on function public.admin_set_task_active(uuid,boolean) from public, anon;
grant execute on function public.admin_set_task_active(uuid,boolean) to authenticated;

commit;
