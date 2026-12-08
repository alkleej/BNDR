-- Supabase Storage runs an INSERT-policy preflight before uploading bytes.
-- Its multipart preflight metadata may include contentLength rather than size;
-- final authorization receives the actual size. Accept either numeric field,
-- preferring actual size when present. The existing helper still enforces the
-- owner, submission status, service MIME, attachment count, and size limits.
-- The bucket remains private with its existing global size/MIME restrictions.
begin;

alter policy works_insert_owner_folder on storage.objects
  with check (
    bucket_id = 'works'
    and case
      when coalesce(metadata ->> 'size', '') ~ '^[0-9]{1,8}$'
        then public.teacher_can_upload_submission_file(
          name,
          metadata ->> 'mimetype',
          (metadata ->> 'size')::bigint
        )
      when coalesce(metadata ->> 'contentLength', '') ~ '^[0-9]{1,8}$'
        then public.teacher_can_upload_submission_file(
          name,
          metadata ->> 'mimetype',
          (metadata ->> 'contentLength')::bigint
        )
      else false
    end
  );

commit;
