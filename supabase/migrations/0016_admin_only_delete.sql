-- Only admins may delete projects and documents. Editors keep create/update.
-- Restrictive policies narrow the existing "editors manage" policies.
begin;
drop policy if exists "only admins delete projects" on public.projects;
create policy "only admins delete projects" on public.projects
  as restrictive for delete to authenticated using (public.has_hub_role(array['admin']));
drop policy if exists "only admins delete documents" on public.documents;
create policy "only admins delete documents" on public.documents
  as restrictive for delete to authenticated using (public.has_hub_role(array['admin']));
commit;
