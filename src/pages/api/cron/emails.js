// Sends timed emails that are due. Called every 5 minutes by the database's
// timer (pg_cron), or by an admin pressing "Send due emails now".
import crypto from 'crypto';
import { getRequestAdmin } from '../../../server/security';
import { sendEmail, serverDb } from '../../../server/mailer';

const sameSecret = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const secret = process.env.SERVER_SECRET;
  if (!secret) return res.status(500).json({ error: 'SERVER_SECRET is not set on this site' });

  const fromTimer = sameSecret(req.headers['x-cron-secret'], secret);
  const admin = fromTimer ? null : await getRequestAdmin(req);
  if (!fromTimer && !admin) return res.status(401).json({ error: 'Not allowed' });

  const db = serverDb();
  const { data: due, error } = await db.rpc('server_claim_due_emails', { p_secret: secret, p_limit: 20 });
  if (error) return res.status(500).json({ error: error.message });

  let sent = 0, failed = 0;
  for (const email of due || []) {
    const { data, error: sendError } = await sendEmail({
      kind: email.kind,
      to: email.to_emails,
      subject: email.subject,
      html: email.html,
      projectId: email.project_id,
      scheduledEmailId: email.id
    });
    await db.rpc('server_finish_scheduled_email', {
      p_secret: secret,
      p_id: email.id,
      p_ok: !sendError,
      p_resend_id: data?.id || null,
      p_error: sendError ? String(sendError.message || sendError) : null
    });
    if (sendError) failed++; else sent++;
  }
  return res.status(200).json({ sent, failed });
}
