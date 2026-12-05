-- Let users update only their own basic contact fields directly. Administrative teacher
-- edits run through a SECURITY DEFINER function that checks the active admin role.
begin;

revoke update on public.profiles from authenticated;
grant update (full_name, phone_number, updated_at) on public.profiles to authenticated;

create or replace function public.admin_update_teacher(
  p_teacher_id uuid,
  p_full_name text,
  p_subject text,
  p_department text default null,
  p_phone_number text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  normalized_name text := regexp_replace(btrim(coalesce(p_full_name, '')), '\s+', ' ', 'g');
  normalized_subject text := regexp_replace(btrim(coalesce(p_subject, '')), '\s+', ' ', 'g');
  normalized_department text := nullif(regexp_replace(btrim(coalesce(p_department, '')), '\s+', ' ', 'g'), '');
  normalized_phone text := nullif(btrim(coalesce(p_phone_number, '')), '');
begin
  if not public.is_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  if p_teacher_id is null
    or char_length(normalized_name) not between 2 and 120
    or char_length(normalized_subject) not between 2 and 80
    or (normalized_department is not null and char_length(normalized_department) > 100)
    or (normalized_phone is not null and normalized_phone !~ '^\+?[0-9 ()-]{7,24}$') then
    raise exception 'invalid_teacher_profile' using errcode = '22023';
  end if;

  update public.profiles
  set full_name = normalized_name,
      subject = normalized_subject,
      department = normalized_department,
      phone_number = normalized_phone
  where id = p_teacher_id and role = 'teacher';

  if not found then
    raise exception 'teacher_not_found' using errcode = 'P0002';
  end if;

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'teacher_profile_updated',
    'profile',
    p_teacher_id,
    jsonb_build_object('fields', jsonb_build_array('full_name', 'subject', 'department', 'phone_number'))
  );
end;
$$;

revoke all on function public.admin_update_teacher(uuid, text, text, text, text) from public, anon;
grant execute on function public.admin_update_teacher(uuid, text, text, text, text) to authenticated;

commit;
