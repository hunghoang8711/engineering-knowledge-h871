-- Motion Simulator: a private bucket for the 3D file saved with a setup (stored gzipped).
-- Additive only: one new bucket and its policies; nothing else changes.
-- Requires 0001 (has_hub_role). Safe to run again.
begin;
insert into storage.buckets (id, name, public, file_size_limit)
values ('h871-motion-models', 'h871-motion-models', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "members read H871 motion models" on storage.objects;
create policy "members read H871 motion models" on storage.objects
  for select to authenticated
  using (bucket_id = 'h871-motion-models' and public.has_hub_role(array['admin','editor','viewer']));
drop policy if exists "editors upload H871 motion models" on storage.objects;
create policy "editors upload H871 motion models" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'h871-motion-models' and public.has_hub_role(array['admin','editor']));
drop policy if exists "editors delete H871 motion models" on storage.objects;
create policy "editors delete H871 motion models" on storage.objects
  for delete to authenticated
  using (bucket_id = 'h871-motion-models' and public.has_hub_role(array['admin','editor']));
commit;
