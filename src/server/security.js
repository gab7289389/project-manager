// Server-only helpers for the /api routes.
import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Returns the signed-in Supabase user for this request, or null.
// The browser sends its session token as "Authorization: Bearer <token>".
export async function getRequestUser(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token || !supabaseUrl || !supabaseAnonKey) return null;
  const supabase = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user;
}

// Returns the signed-in user's team record ({ user_id, role, active, ... })
// if they are an active team member, otherwise null.
export async function getRequestMember(req) {
  const user = await getRequestUser(req);
  if (!user) return null;
  const token = req.headers.authorization.slice(7);
  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data } = await supabase
    .from('team_members')
    .select('user_id, email, role, active')
    .eq('user_id', user.id)
    .maybeSingle();
  return data?.active ? data : null;
}

// Only active admins may use the admin email routes.
export async function getRequestAdmin(req) {
  const member = await getRequestMember(req);
  return member?.role === 'admin' ? member : null;
}

// Escape text before putting it into an email's HTML.
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Read the raw request body (needed to check webhook signatures).
export async function readRawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks).toString('utf8');
}

// Check a Resend webhook signature (Resend signs webhooks with Svix).
// RESEND_WEBHOOK_SECRET holds the signing secret(s) from the Resend dashboard,
// comma separated if you have more than one webhook (e.g. "whsec_abc,whsec_def").
export function verifyResendWebhook(req, rawBody) {
  const secrets = (process.env.RESEND_WEBHOOK_SECRET || '').split(',').map(s => s.trim()).filter(Boolean);
  const id = req.headers['svix-id'];
  const timestamp = req.headers['svix-timestamp'];
  const signatureHeader = req.headers['svix-signature'];
  if (!secrets.length || !id || !timestamp || !signatureHeader) return false;

  // Reject anything older or newer than 5 minutes to stop replays
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;

  const signedContent = `${id}.${timestamp}.${rawBody}`;
  const provided = String(signatureHeader).split(' ')
    .map(part => part.split(','))
    .filter(([version]) => version === 'v1')
    .map(([, sig]) => Buffer.from(sig || '', 'base64'));

  return secrets.some(secret => {
    const key = Buffer.from(secret.replace(/^whsec_/, ''), 'base64');
    const expected = crypto.createHmac('sha256', key).update(signedContent).digest();
    return provided.some(sig => sig.length === expected.length && crypto.timingSafeEqual(sig, expected));
  });
}
