-- Phase 2 · 7/7 · Storage buckets and object policies.
--
--   media-private  originals and unpublished files. Admin (aal2) only; served to the admin
--                  through short-lived signed URLs.
--   media-public   files of published works (content-hashed names, CDN-cacheable).
--                  Anyone can download by URL; only the admin (aal2) can write.
--   avatars        one avatar per reader, at avatars/{user id}/avatar.{jpg|png|webp}. Readers
--                  manage only their own; the fixed name caps each reader's storage use (a
--                  reader could otherwise fill the project's quota with many files).
--
-- Bucket limits are a first line of defence; the server re-validates type and bytes (ST-09).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('media-private', 'media-private', false, 52428800,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf']),
  ('media-public', 'media-public', true, 52428800,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'application/pdf']),
  ('avatars', 'avatars', true, 1048576,
    array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- No policy grants `anon` anything on storage.objects: listing and API downloads of
-- private objects are denied (ST-07). Public buckets are still downloadable by public URL.

create policy "storage: admin reads media"
  on storage.objects for select to authenticated
  using (
    (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  );

create policy "storage: admin uploads media, readers upload own avatar"
  on storage.objects for insert to authenticated
  with check (
    (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars'
        and name ~ ('^' || (select auth.uid())::text || '/avatar\.(jpg|png|webp)$'))
  );

create policy "storage: admin updates media, readers update own avatar"
  on storage.objects for update to authenticated
  using (
    (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  )
  with check (
    (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars'
        and name ~ ('^' || (select auth.uid())::text || '/avatar\.(jpg|png|webp)$'))
  );

create policy "storage: admin deletes media, readers delete own avatar"
  on storage.objects for delete to authenticated
  using (
    (bucket_id in ('media-private', 'media-public') and (select private.is_admin_aal2()))
    or (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  );
