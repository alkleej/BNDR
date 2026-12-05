-- Count submitted curriculum plans, not abandoned drafts from failed uploads.
-- Keep the three-plan maximum transaction-safe on insert and draft-to-submit transitions.
begin;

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
  if new.revision_of is not null or new.status = 'draft' then
    return new;
  end if;

  select s.slug into service_slug
  from public.services s
  where s.id = new.service_id;

  if service_slug is distinct from 'curriculum-plans' then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.teacher_id::text || ':' || new.service_id::text, 0)
  );

  select count(*)::integer into existing_plan_count
  from public.submissions s
  where s.teacher_id = new.teacher_id
    and s.service_id = new.service_id
    and s.revision_of is null
    and s.status <> 'draft'
    and (tg_op = 'INSERT' or s.id <> new.id);

  if existing_plan_count >= 3 then
    raise exception 'curriculum_plan_limit_reached' using errcode = '23514';
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_curriculum_plan_limit() from public, anon, authenticated;
drop trigger if exists submissions_curriculum_plan_limit on public.submissions;
create trigger submissions_curriculum_plan_limit
  before insert or update of status, service_id, teacher_id, revision_of on public.submissions
  for each row execute function public.enforce_curriculum_plan_limit();

commit;
