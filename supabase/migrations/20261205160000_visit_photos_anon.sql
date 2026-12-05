-- LH-19: field / exported-schedule visit photos for staff dispatch (anon key).
-- Separate from portal pet-photos (signed-in clients only).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'visit-photos',
  'visit-photos',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "anon read visit-photos" on storage.objects;
create policy "anon read visit-photos"
  on storage.objects for select to anon
  using (bucket_id = 'visit-photos');

drop policy if exists "anon insert visit-photos" on storage.objects;
create policy "anon insert visit-photos"
  on storage.objects for insert to anon
  with check (bucket_id = 'visit-photos');

drop policy if exists "anon update visit-photos" on storage.objects;
create policy "anon update visit-photos"
  on storage.objects for update to anon
  using (bucket_id = 'visit-photos')
  with check (bucket_id = 'visit-photos');

-- authenticated sessions (if any) get the same field-photo access
drop policy if exists "authenticated read visit-photos" on storage.objects;
create policy "authenticated read visit-photos"
  on storage.objects for select to authenticated
  using (bucket_id = 'visit-photos');

drop policy if exists "authenticated insert visit-photos" on storage.objects;
create policy "authenticated insert visit-photos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'visit-photos');
