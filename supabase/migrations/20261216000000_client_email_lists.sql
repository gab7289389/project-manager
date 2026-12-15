-- =============================================
-- Clients: lists of emails instead of single fields
--  - booking_emails: who gets booking emails (e.g. agent + assistant)
--  - delivery_emails: who gets the files (e.g. agent + assistant + marketing)
-- "email" stays as the first booking email so older code keeps working.
-- The separate "contact person" field goes (it's folded into notes) and the
-- single delivery_email field is replaced by the list.
-- Client files can also be music/sound.
-- Safe to run more than once.
-- =============================================
ALTER TABLE clients ADD COLUMN IF NOT EXISTS booking_emails TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE clients ADD COLUMN IF NOT EXISTS delivery_emails TEXT[] NOT NULL DEFAULT '{}';

UPDATE clients SET booking_emails = ARRAY[email]
WHERE cardinality(booking_emails) = 0 AND COALESCE(email, '') <> '';

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clients' AND column_name = 'delivery_email') THEN
    UPDATE clients SET delivery_emails = array_remove(ARRAY[COALESCE(NULLIF(delivery_email, ''), email)] || COALESCE(additional_emails, '{}'), NULL)
    WHERE cardinality(delivery_emails) = 0;
    ALTER TABLE clients DROP COLUMN delivery_email;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'clients' AND column_name = 'contact_name') THEN
    UPDATE clients SET notes = concat_ws(E'\n', NULLIF(notes, ''), 'Contact: ' || contact_name) WHERE COALESCE(contact_name, '') <> '';
    ALTER TABLE clients DROP COLUMN contact_name;
  END IF;
END $$;

-- Clients that never had a delivery list: files go to their booking emails
UPDATE clients SET delivery_emails = array_remove(ARRAY[email] || COALESCE(additional_emails, '{}'), NULL)
WHERE cardinality(delivery_emails) = 0 AND COALESCE(email, '') <> '';

ALTER TABLE client_assets DROP CONSTRAINT IF EXISTS client_assets_asset_type_check;
ALTER TABLE client_assets ADD CONSTRAINT client_assets_asset_type_check
  CHECK (asset_type IN ('floor_plan_template', 'logo', 'image', 'video', 'audio', 'font', 'document', 'other'));
