-- =============================================
-- SECURITY LOCKDOWN (run once in Supabase > SQL Editor)
--
-- Before running: create your login accounts in
-- Authentication > Users > Add user. Every account that exists
-- when this runs is added to the team automatically.
-- =============================================

-- Bring the schema file in line with the live database
ALTER TABLE clients     ADD COLUMN IF NOT EXISTS additional_emails TEXT[] DEFAULT '{}';
ALTER TABLE magic_links ADD COLUMN IF NOT EXISTS pending_task_ids UUID[] DEFAULT '{}';
ALTER TABLE magic_links ADD COLUMN IF NOT EXISTS accessed_at TIMESTAMP WITH TIME ZONE;

-- ---------------------------------------------
-- Team members: only these accounts can use the app.
-- Even if someone manages to sign up, they get nothing
-- unless their account is listed here.
-- ---------------------------------------------
CREATE TABLE IF NOT EXISTS team_members (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
-- No policies on team_members: it can't be read or changed through the API.

INSERT INTO team_members (user_id)
SELECT id FROM auth.users
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION is_team_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM team_members WHERE user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION is_team_member() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION is_team_member() TO authenticated;

-- ---------------------------------------------
-- Replace the "Allow all" policies
-- ---------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['clients','services','editors','projects','tasks','revisions','magic_links','email_logs']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Allow all" ON %I', t);
    EXECUTE format('DROP POLICY IF EXISTS "Team members only" ON %I', t);
    EXECUTE format(
      'CREATE POLICY "Team members only" ON %I FOR ALL TO authenticated USING (is_team_member()) WITH CHECK (is_team_member())',
      t
    );
  END LOOP;
END $$;

-- ---------------------------------------------
-- Magic links: clients aren't signed in, so they reach their
-- files only through these two functions, which need the token.
-- ---------------------------------------------
-- Recreated (same inputs and outputs) so it runs with the
-- table owner's rights while the tables themselves stay locked.
DROP FUNCTION IF EXISTS validate_magic_link(TEXT);
CREATE FUNCTION validate_magic_link(link_token TEXT)
RETURNS TABLE (
  valid BOOLEAN,
  project_name TEXT,
  client_name TEXT,
  files JSONB
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  SELECT
    ml.expires_at > NOW() AS valid,
    p.name AS project_name,
    c.name AS client_name,
    -- Expired links no longer hand out file addresses
    CASE WHEN ml.expires_at > NOW() THEN (
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id,
        'name', t.file_name,
        'url', t.file_url,
        'type', REPLACE(REPLACE(t.text, 'Submit ', ''), ' to client', '')
      ))
      FROM tasks t
      WHERE t.id = ANY(ml.task_ids)
    ) ELSE NULL END AS files
  FROM magic_links ml
  JOIN projects p ON p.id = ml.project_id
  JOIN clients c ON c.id = ml.client_id
  WHERE ml.token = link_token;
END;
$$;
REVOKE ALL ON FUNCTION validate_magic_link(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION validate_magic_link(TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION mark_magic_link_accessed(link_token TEXT)
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE magic_links
  SET accessed_at = NOW()
  WHERE token = link_token AND expires_at > NOW();
$$;
REVOKE ALL ON FUNCTION mark_magic_link_accessed(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION mark_magic_link_accessed(TEXT) TO anon, authenticated;

-- ---------------------------------------------
-- File storage: only team members can upload, replace or delete.
-- (Downloads still work through the bucket's public links.)
-- ---------------------------------------------
DROP POLICY IF EXISTS "Team members upload project files" ON storage.objects;
DROP POLICY IF EXISTS "Team members update project files" ON storage.objects;
DROP POLICY IF EXISTS "Team members delete project files" ON storage.objects;

CREATE POLICY "Team members upload project files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'project-files' AND public.is_team_member());

CREATE POLICY "Team members update project files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'project-files' AND public.is_team_member());

CREATE POLICY "Team members delete project files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'project-files' AND public.is_team_member());

-- ---------------------------------------------
-- Check: any storage policies still open to everyone?
-- If this lists any policy that isn't one of the three above,
-- delete it in Storage > Policies.
-- ---------------------------------------------
SELECT policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects';
