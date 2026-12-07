-- Tighten the acknowledgement policy to teacher accounts only.
-- This policy-only migration preserves all existing submissions and acknowledgement rows.
begin;

drop policy if exists learning_community_ack_read_self_or_admin on public.learning_community_acknowledgements;
create policy learning_community_ack_read_self_or_admin
  on public.learning_community_acknowledgements for select to authenticated
  using (
    public.is_admin()
    or (
      user_id = (select auth.uid())
      and public.is_active_user()
      and exists (
        select 1 from public.profiles p
        where p.id = (select auth.uid()) and p.role = 'teacher'
      )
    )
  );

drop policy if exists learning_community_ack_insert_owner on public.learning_community_acknowledgements;
create policy learning_community_ack_insert_owner
  on public.learning_community_acknowledgements for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_active_user()
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'teacher'
    )
    and exists (
      select 1
      from public.submissions s
      join public.services svc on svc.id = s.service_id
      where s.id = learning_community_acknowledgements.submission_id
        and s.teacher_id = (select auth.uid())
        and s.status <> 'draft'
        and svc.slug = 'learning-communities'
    )
  );

commit;
