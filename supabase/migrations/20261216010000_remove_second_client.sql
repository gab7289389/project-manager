-- Gabriel decided projects only ever have one client (16/12/2026).
-- No project on staging uses a second client, so the column can go.
alter table public.projects drop column if exists second_client_id;
