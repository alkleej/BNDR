-- Initial school portal schema. Additive only: does not drop existing user data.
-- This project requires application-layer reviews; never place service_role in the browser.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default '',
  role text not null default 'teacher' check (role in ('teacher','supervisor','admin')),
  subject text,
  department text,
  phone_number text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.service_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  service_id uuid not null references public.services(id) on delete cascade,
  can_submit boolean not null default true,
  can_review boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, service_id)
);

create table if not exists public.supervised_subjects (
  supervisor_id uuid not null references public.profiles(id) on delete cascade,
  subject text not null,
  primary key (supervisor_id, subject)
);

create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  service_id uuid not null references public.services(id) on delete restrict,
  title text not null,
  status text not null default 'draft' check (status in ('draft','submitted','in_review','approved','needs_revision')),
  form_data jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id) on delete restrict,
  storage_key text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.visits (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  teacher_id uuid references public.profiles(id) on delete set null,
  subject text,
  scheduled_at timestamptz not null,
  status text not null default 'scheduled' check (status in ('scheduled','completed','cancelled')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.visit_acknowledgements (
  visit_id uuid not null references public.visits(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (visit_id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text not null default '',
  due_at timestamptz,
  assigned_subject text,
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.task_acknowledgements (
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (task_id, user_id)
);

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_published boolean not null default false,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.charter_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null unique,
  title text not null,
  content text not null,
  published_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.charter_acknowledgements (
  charter_version_id uuid not null references public.charter_versions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  acknowledged_at timestamptz not null default now(),
  primary key (charter_version_id, user_id)
);

create table if not exists public.edit_requests (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  note text not null,
  status text not null default 'open' check (status in ('open','resolved','rejected')),
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  reason text not null,
  status text not null default 'open' check (status in ('open','resolved','rejected')),
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists submissions_teacher_created_idx on public.submissions (teacher_id, created_at desc);
create index if not exists submissions_status_created_idx on public.submissions (status, created_at desc);
create index if not exists submission_files_submission_idx on public.submission_files (submission_id);
create index if not exists visits_teacher_schedule_idx on public.visits (teacher_id, scheduled_at);
create index if not exists tasks_active_due_idx on public.tasks (is_active, due_at);
create index if not exists announcements_published_start_idx on public.announcements (is_published, starts_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.is_active
  );
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role in ('admin','supervisor') and p.is_active
  );
$$;

create or replace function public.can_review_teacher(p_teacher_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1
    from public.profiles reviewer
    join public.profiles teacher on teacher.id = p_teacher_id
    join public.supervised_subjects ss on ss.supervisor_id = reviewer.id and ss.subject = teacher.subject
    where reviewer.id = (select auth.uid()) and reviewer.role = 'supervisor'
      and reviewer.is_active and teacher.is_active
  );
$$;

create or replace function public.can_review_submission(p_submission_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.submissions s
    where s.id = p_submission_id and public.can_review_teacher(s.teacher_id)
  );
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name',''), 'teacher')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
for each row execute function public.handle_new_user();

drop trigger if exists submissions_touch_updated_at on public.submissions;
create trigger submissions_touch_updated_at before update on public.submissions
for each row execute function public.touch_updated_at();
drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
for each row execute function public.touch_updated_at();

create or replace function public.review_submission(p_submission_id uuid, p_status text, p_note text default null)
returns public.submissions
language plpgsql security definer set search_path = '' as $$
declare
  result public.submissions;
begin
  if p_status not in ('approved','needs_revision') then
    raise exception 'Invalid review status';
  end if;
  if not public.can_review_submission(p_submission_id) then
    raise exception 'Not authorized to review this submission';
  end if;
  update public.submissions
    set status = p_status, review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now()
    where id = p_submission_id and status in ('submitted','in_review','needs_revision')
    returning * into result;
  if result.id is null then
    raise exception 'Submission is not available for review';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_status, 'submission', p_submission_id, jsonb_build_object('note', p_note));
  return result;
end;
$$;

create or replace function public.acknowledge_task(p_task_id uuid)
returns public.task_acknowledgements
language plpgsql security invoker set search_path = '' as $$
declare result public.task_acknowledgements;
begin
  insert into public.task_acknowledgements(task_id,user_id)
  values (p_task_id, auth.uid())
  on conflict (task_id,user_id) do update set acknowledged_at = now()
  returning * into result;
  return result;
end;
$$;

grant usage on schema public to authenticated;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon;

grant select on public.profiles to authenticated;
grant update (full_name, phone_number, updated_at) on public.profiles to authenticated;
grant select, insert, update, delete on public.services to authenticated;
grant select, insert, update, delete on public.service_permissions to authenticated;
grant select on public.supervised_subjects to authenticated;
grant select, insert, update, delete on public.submissions to authenticated;
revoke update on public.submissions from authenticated;
grant update (title, form_data, status, submitted_at, updated_at) on public.submissions to authenticated;
grant select, insert on public.submission_files to authenticated;
grant select, insert, update, delete on public.visits to authenticated;
grant select, insert, update, delete on public.visit_acknowledgements to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.task_acknowledgements to authenticated;
grant select, insert, update, delete on public.announcements to authenticated;
grant select, insert, update, delete on public.charter_versions to authenticated;
grant select, insert, update, delete on public.charter_acknowledgements to authenticated;
grant select, insert on public.edit_requests to authenticated;
grant select, insert on public.deletion_requests to authenticated;
grant select on public.audit_logs to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.can_review_teacher(uuid) to authenticated;
grant execute on function public.can_review_submission(uuid) to authenticated;
grant execute on function public.review_submission(uuid,text,text) to authenticated;
grant execute on function public.acknowledge_task(uuid) to authenticated;

alter table public.profiles enable row level security;
alter table public.services enable row level security;
alter table public.service_permissions enable row level security;
alter table public.supervised_subjects enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;
alter table public.visits enable row level security;
alter table public.visit_acknowledgements enable row level security;
alter table public.tasks enable row level security;
alter table public.task_acknowledgements enable row level security;
alter table public.announcements enable row level security;
alter table public.charter_versions enable row level security;
alter table public.charter_acknowledgements enable row level security;
alter table public.edit_requests enable row level security;
alter table public.deletion_requests enable row level security;
alter table public.audit_logs enable row level security;

create policy profiles_read_self_or_admin_or_subject_supervisor on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_admin() or exists (
  select 1 from public.supervised_subjects ss
  where ss.supervisor_id = (select auth.uid()) and ss.subject = profiles.subject
));
create policy profiles_update_self_or_admin on public.profiles for update to authenticated
using (id = (select auth.uid()) or public.is_admin())
with check ((id = (select auth.uid()) and is_active) or public.is_admin());

create policy services_read_authenticated on public.services for select to authenticated using (true);
create policy services_admin_manage on public.services for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy service_permissions_read_self_or_admin on public.service_permissions for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy service_permissions_admin_manage on public.service_permissions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy supervised_subjects_read_self_or_admin on public.supervised_subjects for select to authenticated using (supervisor_id = (select auth.uid()) or public.is_admin());

create policy submissions_read_owner_or_reviewer on public.submissions for select to authenticated
using (teacher_id = (select auth.uid()) or public.can_review_teacher(teacher_id));
create policy submissions_insert_owner on public.submissions for insert to authenticated
with check (teacher_id = (select auth.uid()) and status in ('draft','submitted'));
create policy submissions_update_owner_limited on public.submissions for update to authenticated
using (teacher_id = (select auth.uid()) and status in ('draft','needs_revision'))
with check (teacher_id = (select auth.uid()) and status in ('draft','submitted','needs_revision'));

create policy submission_files_read_authorized on public.submission_files for select to authenticated
using (uploaded_by = (select auth.uid()) or public.can_review_submission(submission_id));
create policy submission_files_insert_owner on public.submission_files for insert to authenticated
with check (uploaded_by = (select auth.uid()) and exists (
  select 1 from public.submissions s where s.id = submission_id and s.teacher_id = (select auth.uid()) and s.status in ('draft','needs_revision')
));

create policy visits_read_authorized on public.visits for select to authenticated
using (teacher_id = (select auth.uid()) or public.can_review_teacher(coalesce(teacher_id, '00000000-0000-0000-0000-000000000000'::uuid)) or (subject is not null and exists (select 1 from public.supervised_subjects ss where ss.supervisor_id = (select auth.uid()) and ss.subject = visits.subject)));
create policy visits_admin_manage on public.visits for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy visit_ack_self_or_admin_read on public.visit_acknowledgements for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy visit_ack_self_insert on public.visit_acknowledgements for insert to authenticated with check (user_id = (select auth.uid()));
create policy visit_ack_self_update on public.visit_acknowledgements for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy tasks_read_active_or_admin on public.tasks for select to authenticated
using ((is_active and (assigned_subject is null or exists (select 1 from public.profiles p where p.id = (select auth.uid()) and (p.subject = tasks.assigned_subject or p.role = 'admin')))) or public.is_admin());
create policy tasks_admin_manage on public.tasks for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy task_ack_read_self_or_admin on public.task_acknowledgements for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy task_ack_insert_self on public.task_acknowledgements for insert to authenticated with check (user_id = (select auth.uid()));
create policy task_ack_update_self on public.task_acknowledgements for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy announcements_read_published on public.announcements for select to authenticated using (is_published and starts_at <= now() and (ends_at is null or ends_at > now()));
create policy announcements_admin_manage on public.announcements for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy charter_read_published on public.charter_versions for select to authenticated using (published_at is not null and published_at <= now());
create policy charter_admin_manage on public.charter_versions for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy charter_ack_read_self_or_admin on public.charter_acknowledgements for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());
create policy charter_ack_insert_self on public.charter_acknowledgements for insert to authenticated with check (user_id = (select auth.uid()));

create policy edit_requests_read_owner_or_admin on public.edit_requests for select to authenticated using (requested_by = (select auth.uid()) or public.is_admin());
create policy edit_requests_insert_owner on public.edit_requests for insert to authenticated with check (requested_by = (select auth.uid()) and exists (select 1 from public.submissions s where s.id = submission_id and s.teacher_id = (select auth.uid())));
create policy deletion_requests_read_owner_or_admin on public.deletion_requests for select to authenticated using (requested_by = (select auth.uid()) or public.is_admin());
create policy deletion_requests_insert_owner on public.deletion_requests for insert to authenticated with check (requested_by = (select auth.uid()) and exists (select 1 from public.submissions s where s.id = submission_id and s.teacher_id = (select auth.uid())));
create policy audit_logs_admin_read on public.audit_logs for select to authenticated using (public.is_admin());

insert into public.services (slug,title,description,sort_order) values
('achievement','ملف الإنجاز','جمع الشواهد المهنية ومتابعة اعتمادها.',1),
('curriculum-plans','خطط توزيع المنهج','رفع خطة توزيع المنهج ومتابعة اعتمادها.',2),
('remedial-programs','البرامج العلاجية','توثيق التدخلات وخطط دعم الطلاب.',3),
('assessment-tools','أدوات التقويم المتنوعة','مشاركة أدوات القياس والتقويم.',4),
('teaching-charter','ميثاق أخلاقيات مهنة التعليم','الاطلاع على الميثاق وتأكيد قراءته.',5),
('model-lessons','الدروس النموذجية','مشاركة الخبرات والدروس الصفية.',6),
('learning-communities','مجتمعات التعلم المهنية','تنظيم التعلم والتطوير التعاوني.',7),
('teacher-visits','تبادل زيارات المعلمين','تنظيم ومتابعة الزيارات الفنية.',8)
on conflict (slug) do nothing;

insert into storage.buckets (id, name, public, file_size_limit)
values ('works','works',false,20971520)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create policy works_select_owner_or_reviewer on storage.objects for select to authenticated
using (bucket_id = 'works' and (
  (storage.foldername(name))[1] = (select auth.uid())::text
  or public.is_admin()
  or exists (
    select 1 from public.submission_files sf
    where sf.storage_key = name and public.can_review_submission(sf.submission_id)
  )
));
create policy works_insert_owner_folder on storage.objects for insert to authenticated
with check (bucket_id = 'works' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy works_delete_admin_only on storage.objects for delete to authenticated
using (bucket_id = 'works' and public.is_admin());

-- No anon grants or public policies are created. A trusted project owner must set the first
-- administrator after creating an Auth account; public sign-up never elevates a role.
