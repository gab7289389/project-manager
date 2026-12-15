// Server-only: every email goes out through sendEmail(), so each one is
// written to the email log (Admin > Emails) whether it worked or not.
import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

const resend = new Resend(process.env.RESEND_API_KEY);

export const CLIENT_FROM = '"No Reply @ DXTR" <noreply@send.dxtr.au>';
export const INTERNAL_FROM = 'DXTR Internal <noreply@send.dxtr.au>';
export const INTERNAL_PREFIX = '[DXTR internal]';
export const NOTIFY_EMAILS = ['contact@dxtr.au'];

// Database client for the server-only functions (they check SERVER_SECRET)
export function serverDb() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
}

export async function logEmail(row) {
  if (!process.env.SERVER_SECRET) return null;
  try {
    const { data, error } = await serverDb().rpc('server_log_email', { p_secret: process.env.SERVER_SECRET, p_row: row });
    if (error) console.error('Email log error:', error.message);
    return data || null;
  } catch (e) {
    console.error('Email log error:', e);
    return null;
  }
}

// kind: 'client_delivery' | 'internal' | 'timed' | 'test'
// Internal notices get "[DXTR internal]" at the start of the subject.
export async function sendEmail({ kind, from, to, subject, html, text, replyTo, projectId, clientId, sentBy, scheduledEmailId }) {
  const recipients = Array.isArray(to) ? to : [to];
  const isInternal = kind === 'internal';
  const finalSubject = isInternal && !subject.startsWith(INTERNAL_PREFIX) ? `${INTERNAL_PREFIX} ${subject}` : subject;
  const payload = {
    from: from || (isInternal ? INTERNAL_FROM : CLIENT_FROM),
    to: recipients,
    subject: finalSubject,
    html,
    ...(text ? { text } : {}),
    ...(replyTo ? { replyTo } : isInternal ? {} : { replyTo: ['contact@dxtr.au'] })
  };
  let data = null;
  let error = null;
  try {
    ({ data, error } = await resend.emails.send(payload));
  } catch (e) {
    error = e;
  }
  await logEmail({
    email_id: data?.id || null,
    kind,
    subject: finalSubject,
    html,
    recipients,
    status: error ? 'failed' : 'sent',
    error: error ? String(error.message || error) : null,
    project_id: projectId || null,
    client_id: clientId || null,
    sent_by: sentBy || null,
    scheduled_email_id: scheduledEmailId || null
  });
  return { data, error };
}
