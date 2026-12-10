-- Expose only active announcement fields to the public landing page.
-- This function does not grant anonymous access to the announcements table.
create or replace function public.get_public_announcements()
returns table (
  id uuid,
  title text,
  body text,
  starts_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.title, a.body, a.starts_at
  from public.announcements as a
  where a.is_published is true
    and a.starts_at <= pg_catalog.now()
    and (a.ends_at is null or a.ends_at > pg_catalog.now())
  order by a.starts_at desc
  limit 6;
$$;

-- Keep the data surface narrow: anonymous clients can call this RPC, but
-- receive no direct SELECT privilege on announcements or administrative fields.
grant usage on schema public to anon;
revoke all on function public.get_public_announcements() from public, anon, authenticated;
grant execute on function public.get_public_announcements() to anon;
