-- H871 account-disable enforcement.
-- Apply after 0013_user_management_v2.sql.
-- All authenticated read policies must also require an active H871 role.
-- This closes the permissive USING (true) policies from the original schema.

do $$
declare
  item record;
begin
  for item in
    select * from (values
      ('projects','authenticated read projects'),
      ('customers','authenticated read customers'),
      ('documents','authenticated read documents'),
      ('knowledge_entries','authenticated read knowledge'),
      ('tags','authenticated read tags'),
      ('document_tags','authenticated read document tags'),
      ('project_customers','authenticated read project customers'),
      ('project_ai_analyses','authenticated read project AI analyses'),
      ('project_change_history','authenticated read project change history'),
      ('project_cycle_time_charts','authenticated read project cycle time charts')
    ) as p(table_name, policy_name)
  loop
    execute format('drop policy if exists %I on public.%I', item.policy_name, item.table_name);
  end loop;
end $$;

create policy "active members read projects" on public.projects
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read customers" on public.customers
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read documents" on public.documents
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read knowledge" on public.knowledge_entries
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read tags" on public.tags
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read document tags" on public.document_tags
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read project customers" on public.project_customers
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read project AI analyses" on public.project_ai_analyses
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read project change history" on public.project_change_history
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));
create policy "active members read project cycle time charts" on public.project_cycle_time_charts
  for select to authenticated using (public.has_hub_role(array['admin','editor','viewer']));

-- Private document downloads must also verify an active role, not merely a JWT.
drop policy if exists "authenticated read H871 project documents" on storage.objects;
create policy "active members read H871 project documents"
on storage.objects for select to authenticated
using (
  bucket_id = 'h871-project-documents'
  and public.has_hub_role(array['admin','editor','viewer'])
);

-- The user can no longer use the role lookup as a successful authorization
-- signal after disable; the row is visible only while the account is active.
drop policy if exists "users read own role" on public.user_roles;
create policy "active users read own role" on public.user_roles
  for select to authenticated
  using (
    (user_id = auth.uid() and public.has_hub_role(array['admin','editor','viewer']))
    or public.has_hub_role(array['admin'])
  );
