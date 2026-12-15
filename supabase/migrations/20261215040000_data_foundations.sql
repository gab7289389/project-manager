-- =============================================
-- Data foundations (phase 2/3), all database changes in one go
--  1. Clients: contact name, phone, separate delivery email, price tier
--     (old/new prices), floor plan template + other assets.
--  2. Services and packages get an old and a new price (ex GST).
--  3. Projects: editor due date+time, shoot date, optional second client,
--     packages, brief (music, notes, floor plan instructions, attachments).
--  4. People assigned to each project (shooter, editors).
--  5. Every email we send is logged, and viewable in the admin.
--  6. A queue of timed emails plus a 5-minute timer that sends them.
-- Safe to run more than once. Contains no secrets: the timer's secret and
-- address are stored separately in private.settings (see the end).
-- =============================================

-- ---------------------------------------------
-- 1. Clients
-- ---------------------------------------------
ALTER TABLE clients ADD COLUMN IF NOT EXISTS contact_name TEXT;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS phone TEXT;
-- "email" stays the main email (bookings, invoices); files go to delivery_email when set
ALTER TABLE clients ADD COLUMN IF NOT EXISTS delivery_email TEXT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clients' AND column_name = 'price_tier') THEN
    ALTER TABLE clients ADD COLUMN price_tier TEXT NOT NULL DEFAULT 'new' CHECK (price_tier IN ('old', 'new'));
    -- Clients we already had keep the old prices; anyone added from now on starts on new prices
    UPDATE clients SET price_tier = 'old';
  END IF;
END $$;
ALTER TABLE clients ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Client files: floor plan template, logos and anything else
ALTER TABLE client_assets DROP CONSTRAINT IF EXISTS client_assets_asset_type_check;
ALTER TABLE client_assets ADD CONSTRAINT client_assets_asset_type_check
  CHECK (asset_type IN ('floor_plan_template', 'logo', 'image', 'video', 'font', 'document', 'other'));
ALTER TABLE client_assets ALTER COLUMN created_at SET DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_client_assets_client ON client_assets(client_id);

-- ---------------------------------------------
-- 2. Prices (Australian dollars, ex GST)
-- ---------------------------------------------
ALTER TABLE services ADD COLUMN IF NOT EXISTS price_old NUMERIC(10,2);
ALTER TABLE services ADD COLUMN IF NOT EXISTS price_new NUMERIC(10,2);

CREATE TABLE IF NOT EXISTS packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  -- Names of the services included (same as projects.services)
  services TEXT[] NOT NULL DEFAULT '{}',
  price_old NUMERIC(10,2),
  price_new NUMERIC(10,2),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ---------------------------------------------
-- 3. Projects
-- ---------------------------------------------
-- due_date stays as the client due date (a date, internal only)
ALTER TABLE projects ADD COLUMN IF NOT EXISTS editor_due_at TIMESTAMPTZ;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS shoot_date DATE;
UPDATE projects SET shoot_date = (created_at AT TIME ZONE 'Australia/Perth')::date WHERE shoot_date IS NULL;
ALTER TABLE projects ALTER COLUMN shoot_date SET DEFAULT ((NOW() AT TIME ZONE 'Australia/Perth')::date);
-- client_id is the primary (billed) client; second_client_id is optional
ALTER TABLE projects ADD COLUMN IF NOT EXISTS second_client_id UUID REFERENCES clients(id) ON DELETE SET NULL;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS packages TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS brief_music TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS brief_notes TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS brief_floor_plan TEXT;
-- [{ "name": "...", "url": "...", "size": 123 }]
ALTER TABLE projects ADD COLUMN IF NOT EXISTS brief_attachments JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS idx_projects_editor_due ON projects(editor_due_at);

-- ---------------------------------------------
-- 4. People on each project
-- ---------------------------------------------
CREATE TABLE IF NOT EXISTS project_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES team_members(user_id) ON DELETE CASCADE,
  work_role TEXT NOT NULL CHECK (work_role IN ('shooter', 'photo_editor', 'video_editor', 'floor_plan_editor')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (project_id, work_role, user_id)
);
CREATE INDEX IF NOT EXISTS idx_assignments_user ON project_assignments(user_id);

-- ---------------------------------------------
-- 5. Email log
-- ---------------------------------------------
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS kind TEXT;          -- client_delivery, internal, timed, test
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS subject TEXT;
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS html TEXT;
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS error TEXT;
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS sent_by UUID;
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS scheduled_email_id UUID;
ALTER TABLE email_logs ALTER COLUMN created_at SET DEFAULT NOW();
ALTER TABLE email_logs ALTER COLUMN updated_at SET DEFAULT NOW();
-- Deleting a project or client keeps its email history
ALTER TABLE email_logs DROP CONSTRAINT IF EXISTS email_logs_project_id_fkey;
ALTER TABLE email_logs ADD CONSTRAINT email_logs_project_id_fkey FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL;
ALTER TABLE email_logs DROP CONSTRAINT IF EXISTS email_logs_client_id_fkey;
ALTER TABLE email_logs ADD CONSTRAINT email_logs_client_id_fkey FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_email_logs_created ON email_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_logs_email_id ON email_logs(email_id);

-- ---------------------------------------------
-- 6. Timed emails
-- ---------------------------------------------
CREATE TABLE IF NOT EXISTS scheduled_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  send_at TIMESTAMPTZ NOT NULL,
  kind TEXT NOT NULL DEFAULT 'timed',
  to_emails TEXT[] NOT NULL,
  subject TEXT NOT NULL,
  html TEXT NOT NULL,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  -- Stops the same reminder being queued twice, e.g. 'editor-due-5h:<project id>'
  dedupe_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sending', 'sent', 'failed', 'cancelled')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  resend_id TEXT,
  sent_at TIMESTAMPTZ,
  created_by UUID DEFAULT auth.uid(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scheduled_emails_due ON scheduled_emails(send_at) WHERE status = 'pending';

-- New tables: admins only, like everything else for now
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['packages', 'project_assignments', 'scheduled_emails', 'email_logs', 'client_assets'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "Admins only" ON %I', t);
    EXECUTE format('CREATE POLICY "Admins only" ON %I FOR ALL TO authenticated USING (is_admin()) WITH CHECK (is_admin())', t);
  END LOOP;
END $$;

-- ---------------------------------------------
-- Server-only functions. The website's server code calls these with a
-- shared secret (Vercel env var SERVER_SECRET), so it can log emails and
-- send timed emails without anyone being signed in.
-- ---------------------------------------------
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS private.settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
REVOKE ALL ON private.settings FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.check_server_secret(p_secret TEXT)
RETURNS VOID LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = private, public AS $$
DECLARE expected TEXT;
BEGIN
  SELECT value INTO expected FROM private.settings WHERE key = 'server_secret';
  IF expected IS NULL OR p_secret IS NULL OR p_secret <> expected THEN
    RAISE EXCEPTION 'Not allowed' USING ERRCODE = '42501';
  END IF;
END $$;

-- Write one row to the email log. Returns its id.
CREATE OR REPLACE FUNCTION server_log_email(p_secret TEXT, p_row JSONB)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE new_id UUID;
BEGIN
  PERFORM private.check_server_secret(p_secret);
  INSERT INTO email_logs (email_id, project_id, client_id, recipients, status, event_type, kind, subject, html, error, sent_by, scheduled_email_id)
  VALUES (
    p_row->>'email_id',
    (SELECT id FROM projects WHERE id = NULLIF(p_row->>'project_id', '')::uuid),
    (SELECT id FROM clients WHERE id = NULLIF(p_row->>'client_id', '')::uuid),
    ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_row->'recipients', '[]'::jsonb))),
    COALESCE(p_row->>'status', 'sent'),
    'email.sent',
    p_row->>'kind',
    p_row->>'subject',
    p_row->>'html',
    p_row->>'error',
    NULLIF(p_row->>'sent_by', '')::uuid,
    NULLIF(p_row->>'scheduled_email_id', '')::uuid
  ) RETURNING id INTO new_id;
  RETURN new_id;
END $$;

-- Record a Resend webhook event (delivered, bounced, ...) against the log
CREATE OR REPLACE FUNCTION server_email_event(p_secret TEXT, p_email_id TEXT, p_event TEXT, p_data JSONB)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM private.check_server_secret(p_secret);
  UPDATE email_logs
  SET status = replace(p_event, 'email.', ''), event_type = p_event, event_data = p_data, updated_at = NOW()
  WHERE email_id = p_email_id
    -- never downgrade a bounce/complaint back to "delivered"
    AND COALESCE(status, '') NOT IN ('bounced', 'complained');
END $$;

-- Hand the sender up to p_limit emails that are due, marking them "sending".
-- Emails stuck in "sending" for 10+ minutes (a crash) are picked up again.
CREATE OR REPLACE FUNCTION server_claim_due_emails(p_secret TEXT, p_limit INT DEFAULT 20)
RETURNS SETOF scheduled_emails LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM private.check_server_secret(p_secret);
  RETURN QUERY
  UPDATE scheduled_emails s SET status = 'sending', attempts = s.attempts + 1, sent_at = NOW()
  WHERE s.id IN (
    SELECT id FROM scheduled_emails
    WHERE send_at <= NOW()
      AND (status = 'pending' OR (status = 'sending' AND sent_at < NOW() - INTERVAL '10 minutes'))
    ORDER BY send_at
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  )
  RETURNING s.*;
END $$;

-- Mark a timed email as sent, or failed (retried up to 3 times, 10 minutes apart)
CREATE OR REPLACE FUNCTION server_finish_scheduled_email(p_secret TEXT, p_id UUID, p_ok BOOLEAN, p_resend_id TEXT, p_error TEXT)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM private.check_server_secret(p_secret);
  UPDATE scheduled_emails SET
    status = CASE WHEN p_ok THEN 'sent' WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END,
    send_at = CASE WHEN p_ok OR attempts >= 3 THEN send_at ELSE NOW() + INTERVAL '10 minutes' END,
    resend_id = p_resend_id,
    last_error = p_error,
    sent_at = CASE WHEN p_ok THEN NOW() ELSE NULL END
  WHERE id = p_id;
END $$;

REVOKE ALL ON FUNCTION private.check_server_secret(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION server_log_email(TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION server_email_event(TEXT, TEXT, TEXT, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION server_claim_due_emails(TEXT, INT) FROM PUBLIC;
REVOKE ALL ON FUNCTION server_finish_scheduled_email(TEXT, UUID, BOOLEAN, TEXT, TEXT) FROM PUBLIC;
-- The server talks to the database with the public key, so "anon" may call
-- these; without the secret they refuse.
GRANT EXECUTE ON FUNCTION server_log_email(TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION server_email_event(TEXT, TEXT, TEXT, JSONB) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION server_claim_due_emails(TEXT, INT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION server_finish_scheduled_email(TEXT, UUID, BOOLEAN, TEXT, TEXT) TO anon, authenticated;

-- ---------------------------------------------
-- The timer: every 5 minutes, if a timed email is due, ask the website to
-- send it. Needs these rows in private.settings (set by hand, not in git):
--   server_secret  - same value as the SERVER_SECRET env var in Vercel
--   cron_url       - e.g. https://<site>/api/cron/emails
--   vercel_bypass  - optional, Vercel "protection bypass for automation" key
--                    (only needed when the site is behind Vercel login)
-- ---------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

CREATE OR REPLACE FUNCTION private.kick_email_timer()
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = private, public, extensions AS $$
DECLARE
  url TEXT := (SELECT value FROM private.settings WHERE key = 'cron_url');
  secret TEXT := (SELECT value FROM private.settings WHERE key = 'server_secret');
  bypass TEXT := (SELECT value FROM private.settings WHERE key = 'vercel_bypass');
  hdrs JSONB;
BEGIN
  IF url IS NULL OR secret IS NULL THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.scheduled_emails
    WHERE send_at <= NOW() AND (status = 'pending' OR (status = 'sending' AND sent_at < NOW() - INTERVAL '10 minutes'))
  ) THEN RETURN; END IF;
  hdrs := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret);
  IF bypass IS NOT NULL THEN hdrs := hdrs || jsonb_build_object('x-vercel-protection-bypass', bypass); END IF;
  PERFORM net.http_post(url := url, headers := hdrs, body := '{}'::jsonb, timeout_milliseconds := 30000);
END $$;
REVOKE ALL ON FUNCTION private.kick_email_timer() FROM PUBLIC;

DO $$ BEGIN
  PERFORM cron.unschedule('send-timed-emails') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'send-timed-emails');
  PERFORM cron.schedule('send-timed-emails', '*/5 * * * *', 'SELECT private.kick_email_timer()');
END $$;
