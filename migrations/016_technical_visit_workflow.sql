-- Add a targeted technical-visit workflow while preserving every existing visit and acknowledgement.
begin;

alter table public.visits
  add column if not exists response_status text not null default 'pending',
  add column if not exists response_note text,
  add column if not exists responded_at timestamptz,
  add column if not exists feedback_note text,
  add column if not exists feedback_by uuid references public.profiles(id) on delete set null,
  add column if not exists feedback_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'visits_response_status_check'
      and conrelid = 'public.visits'::regclass
  ) then
    alter table public.visits
      add constraint visits_response_status_check
      check (response_status in ('pending','accepted','declined'));
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'visits_response_note_length_check'
      and conrelid = 'public.visits'::regclass
  ) then
    alter table public.visits
      add constraint visits_response_note_length_check
      check (response_note is null or length(response_note) <= 1000);
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname = 'visits_feedback_note_length_check'
      and conrelid = 'public.visits'::regclass
  ) then
    alter table public.visits
      add constraint visits_feedback_note_length_check
      check (feedback_note is null or length(feedback_note) <= 2000);
  end if;
end;
$$;

create index if not exists visits_response_teacher_schedule_idx
  on public.visits (teacher_id, response_status, scheduled_at desc);

-- Direct table writes are intentionally closed; all state transitions go through the RPCs below.
revoke insert, update, delete on public.visits from authenticated;
grant select on public.visits to authenticated;

drop policy if exists visits_read_authorized on public.visits;
create policy visits_read_authorized on public.visits
  for select to authenticated
  using (
    public.is_active_user()
    and (public.is_admin() or (teacher_id = (select auth.uid()) and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'teacher' and p.is_active
    )))
  );
drop policy if exists visits_admin_manage on public.visits;

create or replace function public.admin_create_technical_visit(
  p_title text,
  p_objective text,
  p_teacher_id uuid,
  p_scheduled_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_visit_id uuid;
  clean_title text := nullif(btrim(coalesce(p_title, '')), '');
  clean_objective text := nullif(btrim(coalesce(p_objective, '')), '');
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if clean_title is null or length(clean_title) > 160
    or clean_objective is null or length(clean_objective) > 2000
    or p_scheduled_at is null or p_scheduled_at <= now() then
    raise exception 'invalid_visit_details' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = p_teacher_id and p.role = 'teacher' and p.is_active
  ) then
    raise exception 'invalid_visit_teacher' using errcode = '22023';
  end if;

  insert into public.visits (title, description, teacher_id, scheduled_at, status, response_status, created_by)
  values (clean_title, clean_objective, p_teacher_id, p_scheduled_at, 'scheduled', 'pending', auth.uid())
  returning id into new_visit_id;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'technical_visit_created', 'visit', new_visit_id,
    jsonb_build_object('title', clean_title, 'teacher_id', p_teacher_id, 'scheduled_at', p_scheduled_at));
  return new_visit_id;
end;
$$;
revoke all on function public.admin_create_technical_visit(text,text,uuid,timestamptz) from public, anon;
grant execute on function public.admin_create_technical_visit(text,text,uuid,timestamptz) to authenticated;

create or replace function public.teacher_respond_technical_visit(
  p_visit_id uuid,
  p_response text,
  p_note text default null
)
returns public.visits
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_visit public.visits;
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if not public.is_active_user()
    or not exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'teacher' and p.is_active) then
    raise exception 'teacher_required' using errcode = '42501';
  end if;
  if p_response not in ('accepted','declined') or (clean_note is not null and length(clean_note) > 1000) then
    raise exception 'invalid_visit_response' using errcode = '22023';
  end if;
  update public.visits
    set response_status = p_response,
        response_note = clean_note,
        responded_at = now()
    where id = p_visit_id
      and teacher_id = auth.uid()
      and response_status = 'pending'
      and status = 'scheduled'
    returning * into updated_visit;
  if updated_visit.id is null then
    raise exception 'visit_not_available_for_response' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'technical_visit_' || p_response, 'visit', p_visit_id,
    jsonb_build_object('response_note', clean_note));
  return updated_visit;
end;
$$;
revoke all on function public.teacher_respond_technical_visit(uuid,text,text) from public, anon;
grant execute on function public.teacher_respond_technical_visit(uuid,text,text) to authenticated;

create or replace function public.admin_add_technical_visit_feedback(
  p_visit_id uuid,
  p_feedback text
)
returns public.visits
language plpgsql
security definer
set search_path = ''
as $$
declare
  updated_visit public.visits;
  clean_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if clean_feedback is null or length(clean_feedback) > 2000 then
    raise exception 'invalid_visit_feedback' using errcode = '22023';
  end if;
  update public.visits
    set feedback_note = clean_feedback,
        feedback_by = auth.uid(),
        feedback_at = now()
    where id = p_visit_id
      and response_status = 'accepted'
      and feedback_note is null
    returning * into updated_visit;
  if updated_visit.id is null then
    raise exception 'visit_not_ready_for_feedback' using errcode = 'P0002';
  end if;
  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), 'technical_visit_feedback_added', 'visit', p_visit_id,
    jsonb_build_object('teacher_id', updated_visit.teacher_id, 'feedback_at', updated_visit.feedback_at));
  return updated_visit;
end;
$$;
revoke all on function public.admin_add_technical_visit_feedback(uuid,text) from public, anon;
grant execute on function public.admin_add_technical_visit_feedback(uuid,text) to authenticated;

commit;
