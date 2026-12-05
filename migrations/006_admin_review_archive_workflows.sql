-- Extend admin workflows without deleting teacher records, submissions, or Storage objects.
begin;

alter table public.submissions drop constraint if exists submissions_status_check;
alter table public.submissions
  add constraint submissions_status_check
  check (status in ('draft','submitted','in_review','approved','needs_revision','rejected'));

create or replace function public.review_submission(p_submission_id uuid, p_status text, p_note text default null)
returns public.submissions
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.submissions;
  normalized_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_status not in ('approved','needs_revision','rejected') then
    raise exception 'invalid_review_status' using errcode = '22023';
  end if;
  if p_status in ('needs_revision','rejected') and normalized_note is null then
    raise exception 'review_note_required' using errcode = '22023';
  end if;
  if not public.can_review_submission(p_submission_id) then
    raise exception 'review_not_authorized' using errcode = '42501';
  end if;

  update public.submissions
    set status = p_status,
        review_note = normalized_note,
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_submission_id
      and status in ('submitted','in_review','needs_revision','rejected')
    returning * into result;

  if result.id is null then
    raise exception 'submission_not_reviewable' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (auth.uid(), p_status, 'submission', p_submission_id, jsonb_build_object('note', normalized_note));
  return result;
end;
$$;

revoke all on function public.review_submission(uuid,text,text) from public, anon;
grant execute on function public.review_submission(uuid,text,text) to authenticated;

create or replace function public.admin_set_teacher_active(p_teacher_id uuid, p_is_active boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  if p_teacher_id is null or p_is_active is null then
    raise exception 'invalid_teacher_status' using errcode = '22023';
  end if;

  update public.profiles
    set is_active = p_is_active,
        updated_at = now()
    where id = p_teacher_id and role = 'teacher';

  if not found then
    raise exception 'teacher_not_found' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    case when p_is_active then 'teacher_restored' else 'teacher_archived' end,
    'profile',
    p_teacher_id,
    jsonb_build_object('is_active', p_is_active)
  );
end;
$$;

revoke all on function public.admin_set_teacher_active(uuid,boolean) from public, anon;
grant execute on function public.admin_set_teacher_active(uuid,boolean) to authenticated;

commit;
