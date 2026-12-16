-- 1. Adding a revision failed on staging: the revisions table had no "type" column.
alter table public.revisions add column if not exists type text;

-- 2. Raw files and a brief per editor (photos, video footage, floor plan).
create table if not exists public.project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  work_group text not null check (work_group in ('photos', 'video', 'floor_plan')),
  purpose text not null check (purpose in ('raw', 'brief')),
  name text not null,
  url text not null,
  size bigint,
  uploaded_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists project_files_project_idx on public.project_files (project_id);
alter table public.project_files enable row level security;
drop policy if exists "Admins only" on public.project_files;
create policy "Admins only" on public.project_files for all to authenticated using (is_admin()) with check (is_admin());

-- Brief text per editor: { "photos": {"notes"}, "video": {"music", "notes"}, "floor_plan": {"notes"} }
alter table public.projects add column if not exists briefs jsonb not null default '{}'::jsonb;

-- Carry over the old single brief
update public.projects set briefs = jsonb_strip_nulls(jsonb_build_object(
    'photos', jsonb_build_object('notes', brief_notes),
    'video', jsonb_build_object('music', brief_music, 'notes', brief_notes),
    'floor_plan', jsonb_build_object('notes', brief_floor_plan)))
  where coalesce(brief_music, brief_notes, brief_floor_plan) is not null;

insert into public.project_files (project_id, work_group, purpose, name, url, size)
  select p.id,
         case a->>'section' when 'music' then 'video' when 'floor_plan' then 'floor_plan' else 'photos' end,
         'brief', coalesce(a->>'name', 'file'), a->>'url', nullif(a->>'size', '')::bigint
  from public.projects p, jsonb_array_elements(coalesce(p.brief_attachments, '[]'::jsonb)) a
  where a->>'url' is not null;

alter table public.projects
  drop column if exists brief_music,
  drop column if exists brief_notes,
  drop column if exists brief_floor_plan,
  drop column if exists brief_attachments;
