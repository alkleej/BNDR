-- Persist each active teacher's acknowledgement of their own learning-community report.
-- Existing submissions and report files remain untouched.
begin;

create table if not exists public.learning_community_acknowledgements (
  submission_id uuid not null references public.submissions(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  acknowledged_at timestamptz not null default now(),
  primary key (submission_id, user_id)
);

revoke all on public.learning_community_acknowledgements from public, anon, authenticated;
grant select on public.learning_community_acknowledgements to authenticated;
grant insert (submission_id, user_id) on public.learning_community_acknowledgements to authenticated;

alter table public.learning_community_acknowledgements enable row level security;

drop policy if exists learning_community_ack_read_self_or_admin on public.learning_community_acknowledgements;
create policy learning_community_ack_read_self_or_admin
  on public.learning_community_acknowledgements for select to authenticated
  using (
    (user_id = (select auth.uid()) and public.is_active_user())
    or public.is_admin()
  );

drop policy if exists learning_community_ack_insert_owner on public.learning_community_acknowledgements;
create policy learning_community_ack_insert_owner
  on public.learning_community_acknowledgements for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_active_user()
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
