-- =============================================
-- ACCOUNTS AND ROLES (run after 20261215000000_security_lockdown.sql)
--
-- Every login belongs to one person with one role:
--   admin, shooter, video_editor, photo_editor, floor_plan_editor
-- Admins can also be given work roles (e.g. Max is an admin who also
-- shoots and edits), so they can be assigned jobs like anyone else.
-- An admin can switch anyone off in one click (they are signed out and
-- can't sign back in) and switch them on again later.
--
-- New people are added by inviting their email first (Team page).
-- An account can only be created for an invited email, so even if
-- someone finds the sign-up endpoint they can't get in.
-- =============================================

-- ---------------------------------------------
-- Team members: add role, name, email and on/off switch
-- ---------------------------------------------
ALTER TABLE team_members
  ADD COLUMN IF NOT EXISTS email TEXT,
  ADD COLUMN IF NOT EXISTS full_name TEXT,
  ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'admin',
  ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMP WITH TIME ZONE,
  -- Extra jobs an admin can be assigned to (shooter, photo_editor, ...)
  ADD COLUMN IF NOT EXISTS also_works_as TEXT[] NOT NULL DEFAULT '{}';

-- Anyone already on the team (the owners) stays an admin; new rows must name a role
ALTER TABLE team_members ALTER COLUMN role DROP DEFAULT;

ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_role_check;
ALTER TABLE team_members ADD CONSTRAINT team_members_role_check
  CHECK (role IN ('admin', 'shooter', 'video_editor', 'photo_editor', 'floor_plan_editor'));

ALTER TABLE team_members DROP CONSTRAINT IF EXISTS team_members_also_works_as_check;
ALTER TABLE team_members ADD CONSTRAINT team_members_also_works_as_check
  CHECK (also_works_as <@ ARRAY['shooter', 'video_editor', 'photo_editor', 'floor_plan_editor']::TEXT[]);

-- Everyone who can be assigned a given job: people with that role,
-- plus admins who also work in it. Use this for assignment lists.
CREATE OR REPLACE VIEW team_workers
WITH (security_invoker = true) AS
SELECT user_id, email, full_name, role AS work_role
FROM team_members WHERE active AND role <> 'admin'
UNION ALL
SELECT user_id, email, full_name, unnest(also_works_as) AS work_role
FROM team_members WHERE active AND role = 'admin';

UPDATE team_members tm SET email = u.email
FROM auth.users u
WHERE u.id = tm.user_id AND tm.email IS NULL;

-- ---------------------------------------------
-- Invites: an email + role waiting for its account
-- ---------------------------------------------
CREATE TABLE IF NOT EXISTS team_invites (
  email TEXT PRIMARY KEY CHECK (email = lower(email)),
  role TEXT NOT NULL CHECK (role IN ('admin', 'shooter', 'video_editor', 'photo_editor', 'floor_plan_editor')),
  full_name TEXT,
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
ALTER TABLE team_invites ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------
-- Who is signed in, and what can they do?
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION current_team_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM team_members WHERE user_id = auth.uid() AND active;
$$;

-- Switched-off accounts no longer count as team members
CREATE OR REPLACE FUNCTION is_team_member()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM team_members WHERE user_id = auth.uid() AND active);
$$;

CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM team_members WHERE user_id = auth.uid() AND active AND role = 'admin');
$$;

REVOKE ALL ON FUNCTION current_team_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION is_team_member() FROM PUBLIC;
REVOKE ALL ON FUNCTION is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION current_team_role() TO authenticated;
GRANT EXECUTE ON FUNCTION is_team_member() TO authenticated;
GRANT EXECUTE ON FUNCTION is_admin() TO authenticated;

-- ---------------------------------------------
-- Business data: admins only for now.
-- Shooter and editor dashboards will each get their own,
-- narrower rules when they are built.
-- ---------------------------------------------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['clients','services','editors','projects','tasks','revisions','magic_links','email_logs','client_assets','editor_sessions']
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS "Allow all" ON %I', t);
      EXECUTE format('DROP POLICY IF EXISTS %I ON %I', 'Allow all for ' || t, t);
      EXECUTE format('DROP POLICY IF EXISTS "Team members only" ON %I', t);
      EXECUTE format('DROP POLICY IF EXISTS "Admins only" ON %I', t);
      EXECUTE format(
        'CREATE POLICY "Admins only" ON %I FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin())',
        t
      );
    END IF;
  END LOOP;
END $$;

-- Team list: you can see yourself; admins can see everyone.
-- Changes only go through the admin functions below.
DROP POLICY IF EXISTS "See yourself, admins see all" ON team_members;
CREATE POLICY "See yourself, admins see all" ON team_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_admin());

DROP POLICY IF EXISTS "Admins manage invites" ON team_invites;
CREATE POLICY "Admins manage invites" ON team_invites
  FOR ALL TO authenticated
  USING (is_admin()) WITH CHECK (is_admin());

-- ---------------------------------------------
-- Only invited emails can get an account.
-- When the account is created, it joins the team with the invited role.
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE inv team_invites%ROWTYPE;
BEGIN
  SELECT * INTO inv FROM team_invites WHERE email = lower(NEW.email);
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This email has not been invited';
  END IF;
  INSERT INTO team_members (user_id, email, full_name, role)
  VALUES (NEW.id, lower(NEW.email), inv.full_name, inv.role)
  ON CONFLICT (user_id) DO NOTHING;
  DELETE FROM team_invites WHERE email = inv.email;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION handle_new_auth_user() FROM PUBLIC;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_auth_user();

-- ---------------------------------------------
-- Admin actions (called from the Team page)
-- ---------------------------------------------
CREATE OR REPLACE FUNCTION admin_invite_member(invite_email TEXT, invite_role TEXT, invite_name TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE clean_email TEXT := lower(trim(invite_email));
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can invite people'; END IF;
  IF clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'That email address looks wrong'; END IF;
  IF EXISTS (SELECT 1 FROM team_members WHERE email = clean_email) THEN
    RAISE EXCEPTION 'That person is already on the team';
  END IF;
  INSERT INTO team_invites (email, role, full_name, invited_by)
  VALUES (clean_email, invite_role, NULLIF(trim(invite_name), ''), auth.uid())
  ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, full_name = EXCLUDED.full_name, invited_by = EXCLUDED.invited_by;
END;
$$;

CREATE OR REPLACE FUNCTION admin_set_member_role(member_id UUID, new_role TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can change roles'; END IF;
  IF member_id = auth.uid() AND new_role <> 'admin' THEN
    RAISE EXCEPTION 'You can''t remove your own admin access';
  END IF;
  UPDATE team_members SET role = new_role WHERE user_id = member_id;
END;
$$;

-- One-click switch off / on. Switching off signs the person out
-- everywhere and stops them signing back in.
CREATE OR REPLACE FUNCTION admin_set_member_active(member_id UUID, make_active BOOLEAN)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can switch accounts on or off'; END IF;
  IF member_id = auth.uid() AND NOT make_active THEN
    RAISE EXCEPTION 'You can''t switch off your own account';
  END IF;

  UPDATE team_members
  SET active = make_active,
      deactivated_at = CASE WHEN make_active THEN NULL ELSE NOW() END
  WHERE user_id = member_id;

  UPDATE auth.users
  SET banned_until = CASE WHEN make_active THEN NULL ELSE 'infinity'::timestamptz END
  WHERE id = member_id;

  IF NOT make_active THEN
    DELETE FROM auth.sessions WHERE user_id = member_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION admin_set_member_also_works_as(member_id UUID, work_roles TEXT[])
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can change roles'; END IF;
  UPDATE team_members SET also_works_as = COALESCE(work_roles, '{}') WHERE user_id = member_id;
END;
$$;
REVOKE ALL ON FUNCTION admin_set_member_also_works_as(UUID, TEXT[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_set_member_also_works_as(UUID, TEXT[]) TO authenticated;

REVOKE ALL ON FUNCTION admin_invite_member(TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_set_member_role(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_set_member_active(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_invite_member(TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_set_member_role(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_set_member_active(UUID, BOOLEAN) TO authenticated;

-- ---------------------------------------------
-- File storage: only admins can list, upload, replace or delete.
-- (Client downloads still work through the bucket's public links.)
-- ---------------------------------------------
DROP POLICY IF EXISTS "Team members upload project files" ON storage.objects;
DROP POLICY IF EXISTS "Team members update project files" ON storage.objects;
DROP POLICY IF EXISTS "Team members delete project files" ON storage.objects;
DROP POLICY IF EXISTS "staging project-files read" ON storage.objects;
DROP POLICY IF EXISTS "staging project-files insert" ON storage.objects;
DROP POLICY IF EXISTS "staging project-files delete" ON storage.objects;
DROP POLICY IF EXISTS "Admins read project files" ON storage.objects;
DROP POLICY IF EXISTS "Admins upload project files" ON storage.objects;
DROP POLICY IF EXISTS "Admins update project files" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete project files" ON storage.objects;

CREATE POLICY "Admins read project files" ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'project-files' AND public.is_admin());
CREATE POLICY "Admins upload project files" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'project-files' AND public.is_admin());
CREATE POLICY "Admins update project files" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'project-files' AND public.is_admin());
CREATE POLICY "Admins delete project files" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'project-files' AND public.is_admin());
