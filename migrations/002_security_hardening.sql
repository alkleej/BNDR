-- Security hardening after review. Additive policy/function changes only; no application rows are deleted.

create or replace function public.is_active_user()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.is_active
  );
$$;
revoke all on function public.is_active_user() from public, anon;
grant execute on function public.is_active_user() to authenticated;

-- Active accounts only; an inactive account can read its own profile solely to display the
-- disabled state and sign out. Supervisors must also be active to inspect subject profiles.
alter policy profiles_read_self_or_admin_or_subject_supervisor on public.profiles
using (
  id = (select auth.uid())
  or public.is_admin()
  or (public.is_active_user() and exists (
    select 1 from public.supervised_subjects ss
    where ss.supervisor_id = (select auth.uid()) and ss.subject = profiles.subject
  ))
);
alter policy profiles_update_self_or_admin on public.profiles
using ((id = (select auth.uid()) and public.is_active_user()) or public.is_admin())
with check (((id = (select auth.uid()) and public.is_active_user() and is_active)) or public.is_admin());
alter policy services_read_authenticated on public.services using (public.is_active_user());
alter policy service_permissions_read_self_or_admin on public.service_permissions
using ((user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy supervised_subjects_read_self_or_admin on public.supervised_subjects
using ((supervisor_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());

alter policy submissions_read_owner_or_reviewer on public.submissions
using ((teacher_id = (select auth.uid()) and public.is_active_user()) or public.can_review_teacher(teacher_id));
alter policy submissions_insert_owner on public.submissions
with check (public.is_active_user() and teacher_id = (select auth.uid()) and status in ('draft','submitted'));
alter policy submissions_update_owner_limited on public.submissions
using (public.is_active_user() and teacher_id = (select auth.uid()) and status in ('draft','needs_revision'))
with check (public.is_active_user() and teacher_id = (select auth.uid()) and status in ('draft','submitted','needs_revision'));

alter policy submission_files_read_authorized on public.submission_files
using ((uploaded_by = (select auth.uid()) and public.is_active_user()) or public.can_review_submission(submission_id));
alter policy submission_files_insert_owner on public.submission_files
with check (
  public.is_active_user()
  and uploaded_by = (select auth.uid())
  and (storage.foldername(storage_key))[1] = (select auth.uid())::text
  and (storage.foldername(storage_key))[2] = submission_id::text
  and exists (
    select 1 from public.submissions s
    where s.id = submission_id and s.teacher_id = (select auth.uid())
      and s.status in ('draft','needs_revision')
  )
);

alter policy visits_read_authorized on public.visits
using (
  public.is_active_user()
  and (
    teacher_id = (select auth.uid())
    or public.can_review_teacher(coalesce(teacher_id, '00000000-0000-0000-0000-000000000000'::uuid))
    or (subject is not null and exists (
      select 1 from public.supervised_subjects ss
      where ss.supervisor_id = (select auth.uid()) and ss.subject = visits.subject
    ))
  )
);
alter policy visit_ack_self_or_admin_read on public.visit_acknowledgements
using ((user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy visit_ack_self_insert on public.visit_acknowledgements
with check (public.is_active_user() and user_id = (select auth.uid()));
alter policy visit_ack_self_update on public.visit_acknowledgements
using (public.is_active_user() and user_id = (select auth.uid()))
with check (public.is_active_user() and user_id = (select auth.uid()));

alter policy tasks_read_active_or_admin on public.tasks
using (
  (public.is_active_user() and is_active and (
    assigned_subject is null
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and (p.subject = tasks.assigned_subject or p.role = 'admin')
    )
  ))
  or public.is_admin()
);
alter policy task_ack_read_self_or_admin on public.task_acknowledgements
using ((user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy task_ack_insert_self on public.task_acknowledgements
with check (public.is_active_user() and user_id = (select auth.uid()));
alter policy task_ack_update_self on public.task_acknowledgements
using (public.is_active_user() and user_id = (select auth.uid()))
with check (public.is_active_user() and user_id = (select auth.uid()));

alter policy announcements_read_published on public.announcements
using (public.is_active_user() and is_published and starts_at <= now() and (ends_at is null or ends_at > now()));
alter policy charter_read_published on public.charter_versions
using (public.is_active_user() and published_at is not null and published_at <= now());
alter policy charter_ack_read_self_or_admin on public.charter_acknowledgements
using ((user_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy charter_ack_insert_self on public.charter_acknowledgements
with check (public.is_active_user() and user_id = (select auth.uid()));

alter policy edit_requests_read_owner_or_admin on public.edit_requests
using ((requested_by = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy edit_requests_insert_owner on public.edit_requests
with check (
  public.is_active_user() and requested_by = (select auth.uid())
  and exists (select 1 from public.submissions s where s.id = submission_id and s.teacher_id = (select auth.uid()))
);
alter policy deletion_requests_read_owner_or_admin on public.deletion_requests
using ((requested_by = (select auth.uid()) and public.is_active_user()) or public.is_admin());
alter policy deletion_requests_insert_owner on public.deletion_requests
with check (
  public.is_active_user() and requested_by = (select auth.uid())
  and exists (select 1 from public.submissions s where s.id = submission_id and s.teacher_id = (select auth.uid()))
);

-- Every uploaded object must be within the active teacher's own draft/revision submission folder.
alter policy works_select_owner_or_reviewer on storage.objects
using (
  bucket_id = 'works'
  and (
    ((storage.foldername(name))[1] = (select auth.uid())::text and public.is_active_user())
    or public.is_admin()
    or exists (
      select 1 from public.submission_files sf
      where sf.storage_key = name and public.can_review_submission(sf.submission_id)
    )
  )
);
alter policy works_insert_owner_folder on storage.objects
with check (
  bucket_id = 'works'
  and public.is_active_user()
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (
    select 1 from public.submissions s
    where s.id::text = (storage.foldername(name))[2]
      and s.teacher_id = (select auth.uid()) and s.status in ('draft','needs_revision')
  )
);
