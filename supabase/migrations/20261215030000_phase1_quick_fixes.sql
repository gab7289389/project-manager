-- =============================================
-- Phase 1 quick fixes (all database changes in one go)
--  1. Projects remember when they were completed, so the completed list
--     can show the newest at the top.
--  2. Projects can be marked completed by hand ("manual complete"),
--     whatever state their tasks are in.
--  3. Client download links last 3 months instead of 7 days.
--  4. The download page can show the link's real expiry date.
-- Safe to run more than once.
-- =============================================

-- 1 + 2: new project columns
ALTER TABLE projects ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS manually_completed BOOLEAN NOT NULL DEFAULT FALSE;

-- Fill in a completion time for projects that are already completed:
-- the last time a file was sent to the client, otherwise the last update.
UPDATE projects p
SET completed_at = COALESCE(
  (SELECT MAX(t.sent_at) FROM tasks t WHERE t.project_id = p.id),
  p.updated_at,
  p.created_at
)
WHERE p.status = 'completed' AND p.completed_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_projects_completed_at ON projects(completed_at DESC);

-- 3: links last 3 months. Links that still work get stretched to
-- 3 months from when they were made.
ALTER TABLE magic_links ALTER COLUMN expires_at SET DEFAULT (NOW() + INTERVAL '3 months');
UPDATE magic_links
SET expires_at = created_at + INTERVAL '3 months'
WHERE expires_at > NOW() AND expires_at < created_at + INTERVAL '3 months';

-- 4: same function as before, plus the expiry date
DROP FUNCTION IF EXISTS validate_magic_link(TEXT);
CREATE FUNCTION validate_magic_link(link_token TEXT)
RETURNS TABLE (
  valid BOOLEAN,
  project_name TEXT,
  client_name TEXT,
  files JSONB,
  expires_at TIMESTAMPTZ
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
    ) ELSE NULL END AS files,
    ml.expires_at
  FROM magic_links ml
  JOIN projects p ON p.id = ml.project_id
  JOIN clients c ON c.id = ml.client_id
  WHERE ml.token = link_token;
END;
$$;
REVOKE ALL ON FUNCTION validate_magic_link(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION validate_magic_link(TEXT) TO anon, authenticated;
