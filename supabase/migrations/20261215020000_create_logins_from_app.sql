-- =============================================
-- CREATE LOGINS FROM THE APP (run after 20261215010000_accounts_and_roles.sql)
--
-- Admins add people on the Team page with a temporary password.
-- The first time that person signs in, they must choose their own password.
-- Admins can also reset someone's password to a new temporary one.
-- =============================================

ALTER TABLE team_members
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- Add a person and create their login in one step
CREATE OR REPLACE FUNCTION admin_create_member(new_email TEXT, new_role TEXT, new_name TEXT, temp_password TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  clean_email TEXT := lower(trim(new_email));
  new_id UUID := gen_random_uuid();
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can add people'; END IF;
  IF clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN RAISE EXCEPTION 'That email address looks wrong'; END IF;
  IF length(coalesce(temp_password, '')) < 8 THEN RAISE EXCEPTION 'The temporary password needs at least 8 characters'; END IF;
  IF EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = clean_email) THEN
    RAISE EXCEPTION 'That email already has a login';
  END IF;

  -- The new-login check (handle_new_auth_user) reads this invite and adds them to the team
  INSERT INTO team_invites (email, role, full_name, invited_by)
  VALUES (clean_email, new_role, NULLIF(trim(new_name), ''), auth.uid())
  ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, full_name = EXCLUDED.full_name, invited_by = EXCLUDED.invited_by;

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) VALUES (
    '00000000-0000-0000-0000-000000000000', new_id, 'authenticated', 'authenticated', clean_email,
    crypt(temp_password, gen_salt('bf')), NOW(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', NULLIF(trim(new_name), '')),
    NOW(), NOW(),
    '', '', '', '', '', '', '', ''
  );

  INSERT INTO auth.identities (user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
  VALUES (
    new_id, new_id::text, 'email',
    jsonb_build_object('sub', new_id::text, 'email', clean_email, 'email_verified', true),
    NULL, NOW(), NOW()
  );

  UPDATE team_members SET must_change_password = TRUE WHERE user_id = new_id;
  RETURN new_id;
END;
$$;

-- Give someone a new temporary password (they choose their own at next sign-in)
CREATE OR REPLACE FUNCTION admin_reset_member_password(member_id UUID, temp_password TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
BEGIN
  IF NOT is_admin() THEN RAISE EXCEPTION 'Only admins can reset passwords'; END IF;
  IF member_id = auth.uid() THEN RAISE EXCEPTION 'Use "Change my password" for your own account'; END IF;
  IF length(coalesce(temp_password, '')) < 8 THEN RAISE EXCEPTION 'The temporary password needs at least 8 characters'; END IF;
  UPDATE auth.users SET encrypted_password = crypt(temp_password, gen_salt('bf')), updated_at = NOW() WHERE id = member_id;
  UPDATE team_members SET must_change_password = TRUE WHERE user_id = member_id;
  DELETE FROM auth.sessions WHERE user_id = member_id;
END;
$$;

-- Called by the app after someone has set their own password
CREATE OR REPLACE FUNCTION clear_my_password_flag()
RETURNS VOID
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE team_members SET must_change_password = FALSE WHERE user_id = auth.uid();
$$;

REVOKE ALL ON FUNCTION admin_create_member(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION admin_reset_member_password(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION clear_my_password_flag() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_create_member(TEXT, TEXT, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION admin_reset_member_password(UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION clear_my_password_flag() TO authenticated;
