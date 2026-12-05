-- Store random login IDs separately from profiles so subject supervisors do not learn them.
-- Authentication uses a deterministic, non-deliverable internal alias only at the Auth boundary.
-- No browser role can create, change, or remove login IDs; trusted provisioning must do so.

begin;

create table if not exists public.account_login_ids (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  login_id text not null,
  created_at timestamptz not null default now(),
  constraint account_login_ids_login_id_format check (login_id ~ '^[0-9]{10}$'),
  constraint account_login_ids_login_id_unique unique (login_id)
);

alter table public.account_login_ids enable row level security;
revoke all on table public.account_login_ids from public, anon, authenticated;
grant select on table public.account_login_ids to authenticated;

drop policy if exists account_login_ids_read_self_or_admin on public.account_login_ids;
create policy account_login_ids_read_self_or_admin
on public.account_login_ids for select to authenticated
using (
  (user_id = (select auth.uid()) and public.is_active_user())
  or public.is_admin()
);

-- Keep the internal Auth alias out of profiles, which subject supervisors may read.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    case
      when lower(coalesce(new.email, '')) like '%@accounts.schoolportal.invalid' then null
      else new.email
    end,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    'teacher'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

commit;
