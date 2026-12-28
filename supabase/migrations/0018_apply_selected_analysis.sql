-- Apply one chosen analysis (not just the latest) to the project: summary, tags and
-- Main Concept are replaced together and a history snapshot is appended.
begin;

create or replace function public.apply_analysis_to_project(
  p_analysis_id uuid,
  p_tags text[] default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_analysis public.project_ai_analyses%rowtype;
  v_project public.projects%rowtype;
  v_doc public.documents%rowtype;
  v_tags text[];
  v_event_id uuid;
begin
  if v_user_id is null or not public.has_hub_role(array['admin','editor']) then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_analysis from public.project_ai_analyses
  where id = p_analysis_id and status = 'succeeded';
  if not found then raise exception 'SUCCESSFUL_ANALYSIS_NOT_FOUND'; end if;
  if nullif(trim(coalesce(v_analysis.summary, '')), '') is null then
    raise exception 'SUCCESSFUL_ANALYSIS_HAS_NO_SUMMARY';
  end if;

  select * into v_project from public.projects where id = v_analysis.project_id for update;
  if not found then raise exception 'PROJECT_NOT_FOUND'; end if;
  select * into v_doc from public.documents
  where id = v_analysis.document_id and project_id = v_project.id;
  if not found then raise exception 'MAIN_CONCEPT_DOCUMENT_MUST_BELONG_TO_PROJECT'; end if;

  -- Trimmed, without case-insensitive duplicates, in the given order.
  select coalesce(array_agg(tag order by position), '{}'::text[]) into v_tags
  from (
    select distinct on (lower(trim(t.tag))) trim(t.tag) as tag, t.position
    from unnest(coalesce(p_tags, v_analysis.suggested_tags, '{}'::text[]))
      with ordinality as t(tag, position)
    where trim(t.tag) <> ''
    order by lower(trim(t.tag)), t.position
  ) unique_tags;

  update public.projects
  set main_concept_document_id = v_doc.id,
      description = v_analysis.summary,
      tags = v_tags,
      updated_at = now()
  where id = v_project.id;

  insert into public.project_change_history (
    project_id, event_type, source_analysis_id, source_document_id,
    source_version_label, previous_description, new_description,
    previous_tags, new_tags, previous_main_concept_document_id,
    new_main_concept_document_id, changed_by, change_note
  ) values (
    v_project.id,
    case when v_project.main_concept_document_id is null then 'main_concept_applied'
         else 'main_concept_changed' end,
    v_analysis.id, v_doc.id, v_doc.version_label,
    v_project.description, v_analysis.summary,
    coalesce(v_project.tags, '{}'::text[]), v_tags,
    v_project.main_concept_document_id, v_doc.id, v_user_id,
    'Applied a chosen AI analysis version'
  ) returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke all on function public.apply_analysis_to_project(uuid, text[]) from public, anon;
grant execute on function public.apply_analysis_to_project(uuid, text[]) to authenticated;

commit;
