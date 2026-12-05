-- Enforce teacher-service upload constraints at the private Storage boundary.
-- Existing objects and submission records are preserved.
begin;

update storage.buckets
set public = false,
    file_size_limit = 15728640,
    allowed_mime_types = array[
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'image/jpeg',
      'image/png'
    ]::text[]
where id = 'works';

create or replace function public.teacher_can_upload_submission_file(
  p_key text,
  p_mime_type text,
  p_size bigint
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  actor_id uuid := (select auth.uid());
  key_parts text[];
  target_submission_id uuid;
  service_slug text;
  submission_form_data jsonb;
  clean_mime_type text := lower(coalesce(p_mime_type, ''));
  existing_file_count integer := 0;
begin
  if actor_id is null or not public.is_active_user()
     or p_size is null or p_size < 1 or p_size > 15728640 then
    return false;
  end if;

  key_parts := string_to_array(coalesce(p_key, ''), '/');
  if cardinality(key_parts) <> 3
     or key_parts[1] <> actor_id::text
     or key_parts[2] !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;

  target_submission_id := key_parts[2]::uuid;
  select svc.slug, sub.form_data
    into service_slug, submission_form_data
    from public.submissions sub
    join public.services svc on svc.id = sub.service_id
   where sub.id = target_submission_id
     and sub.teacher_id = actor_id
     and sub.status in ('draft', 'needs_revision');

  if not found then
    return false;
  end if;

  if service_slug = 'achievement' then
    if clean_mime_type <> 'application/pdf'
       or coalesce(submission_form_data ->> 'achievement_submission_type', '') <> 'file' then
      return false;
    end if;
  elsif service_slug in ('curriculum-plans') then
    if clean_mime_type not in (
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) then return false; end if;
  elsif service_slug in ('remedial-programs', 'learning-communities') then
    if clean_mime_type <> 'application/pdf' then return false; end if;
  elsif service_slug = 'assessment-tools' then
    if clean_mime_type not in (
      'application/pdf', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ) then return false; end if;
  elsif service_slug = 'model-lessons' then
    if clean_mime_type not in ('application/pdf', 'image/jpeg', 'image/png') then return false; end if;
  elsif service_slug = 'teacher-visits' then
    if clean_mime_type not in ('image/jpeg', 'image/png') or p_size > 5242880 then return false; end if;
  else
    return false;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('works:' || target_submission_id::text, 0)
  );
  select count(*)::integer
    into existing_file_count
    from storage.objects obj
   where obj.bucket_id = 'works'
     and split_part(obj.name, '/', 1) = actor_id::text
     and split_part(obj.name, '/', 2) = target_submission_id::text;

  if service_slug = 'teacher-visits' then
    return existing_file_count < 4;
  end if;
  return existing_file_count < 1;
end;
$$;

revoke all on function public.teacher_can_upload_submission_file(text, text, bigint)
  from public, anon;
grant execute on function public.teacher_can_upload_submission_file(text, text, bigint)
  to authenticated;

drop policy if exists works_insert_owner_folder on storage.objects;
create policy works_insert_owner_folder
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'works'
    and case
      when coalesce(metadata ->> 'size', '') ~ '^[0-9]+$'
        then public.teacher_can_upload_submission_file(
          name,
          metadata ->> 'mimetype',
          (metadata ->> 'size')::bigint
        )
      else false
    end
  );

commit;
