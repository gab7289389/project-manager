import { getRequestAdmin, escapeHtml } from '../../server/security';
import { sendEmail, NOTIFY_EMAILS } from '../../server/mailer';

// A clear line saying this is our own copy, and who the client email went to
const internalBanner = (clientEmail, failed) => `
  <p style="background:#f3f4f6;border-left:4px solid #6b7280;padding:8px 12px;color:#374151;font-size:13px;">
    Internal notice for the DXTR team, not a copy of the client's email.${clientEmail ? `<br><strong>${failed ? 'The client email was meant for' : 'The client email went to'}:</strong> ${clientEmail}` : ''}
  </p>`;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const admin = await getRequestAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Not signed in as an admin' });
  }

  try {
    const { type, data: rawData = {} } = req.body;
    // Escape everything that goes into the email HTML
    const data = {
      ...rawData,
      projectName: escapeHtml(rawData.projectName),
      clientName: escapeHtml(rawData.clientName),
      clientEmail: escapeHtml(rawData.clientEmail),
      revisionNote: rawData.revisionNote ? escapeHtml(rawData.revisionNote) : '',
      error: rawData.error ? escapeHtml(rawData.error) : '',
      message: rawData.message ? escapeHtml(String(rawData.message).slice(0, 2000)).replace(/\n/g, '<br>') : '',
      files: Array.isArray(rawData.files) ? rawData.files.map(f => escapeHtml(f)) : []
    };

    let subject = '';
    let html = '';

    switch (type) {
      case 'files_sent':
        subject = data.success 
          ? `✅ Files sent to ${data.clientName}` 
          : `⚠️ FAILED: Files to ${data.clientName}`;
        html = `
          <div style="font-family: sans-serif; max-width: 600px;">
            <h2 style="color: ${data.success ? '#10b981' : '#ef4444'};">
              ${data.success ? '✅ Files Sent Successfully' : '⚠️ File Send Failed'}
            </h2>
            <p><strong>Project:</strong> ${data.projectName}</p>
            <p><strong>Client:</strong> ${data.clientName} (${data.clientEmail})</p>
            <p><strong>Files:</strong></p>
            <ul>
              ${data.files.map(f => `<li>${f}</li>`).join('')}
            </ul>
            ${!data.success ? `<p style="color: #ef4444;"><strong>Error:</strong> ${data.error || 'Unknown error'}</p>` : ''}
            <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
              Sent at ${new Date().toLocaleString('en-AU', { timeZone: 'Australia/Perth' })}
            </p>
          </div>
        `;
        break;

      case 'project_complete':
        subject = `🎉 Status Updated: Complete (${data.projectName})`;
        html = `
          <div style="font-family: sans-serif; max-width: 600px;">
            <h2 style="color: #10b981;">🎉 Status Updated: Complete</h2>
            <p><strong>Project:</strong> ${data.projectName}</p>
            <p><strong>Client:</strong> ${data.clientName}</p>
            <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
              Completed at ${new Date().toLocaleString('en-AU', { timeZone: 'Australia/Perth' })}
            </p>
          </div>
        `;
        break;

      case 'project_revision':
        subject = `🔄 Status Updated: Revision (${data.projectName})`;
        html = `
          <div style="font-family: sans-serif; max-width: 600px;">
            <h2 style="color: #f59e0b;">🔄 Status Updated: Revision</h2>
            <p><strong>Project:</strong> ${data.projectName}</p>
            <p><strong>Client:</strong> ${data.clientName}</p>
            ${data.revisionNote ? `<p><strong>Note:</strong> ${data.revisionNote}</p>` : ''}
            <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
              Updated at ${new Date().toLocaleString('en-AU', { timeZone: 'Australia/Perth' })}
            </p>
          </div>
        `;
        break;

      case 'revision_sent':
      case 'resend_sent': {
        const isRevision = type === 'revision_sent';
        subject = isRevision
          ? `🔄 Revision sent to ${data.clientName} (${data.projectName})`
          : `📎 Download link resent to ${data.clientName} (${data.projectName})`;
        html = `
          <div style="font-family: sans-serif; max-width: 600px;">
            <h2 style="color: #7c3aed;">${isRevision ? '🔄 Revision sent to client' : '📎 Download link resent'}</h2>
            <p><strong>Project:</strong> ${data.projectName}</p>
            <p><strong>Client:</strong> ${data.clientName} (${data.clientEmail})</p>
            <p><strong>Files:</strong></p>
            <ul>
              ${data.files.map(f => `<li>${f}</li>`).join('')}
            </ul>
            ${data.message ? `<p><strong>Message to client:</strong><br>${data.message}</p>` : ''}
            <p style="color: #6b7280; font-size: 12px; margin-top: 20px;">
              Sent at ${new Date().toLocaleString('en-AU', { timeZone: 'Australia/Perth' })}. You'll get a separate email once it's delivered.
            </p>
          </div>
        `;
        break;
      }

      default:
        return res.status(400).json({ error: 'Unknown notification type' });
    }

    // Banner goes straight after the opening <div>
    html = html.replace(/(<div[^>]*>)/, `$1${internalBanner(type === 'project_complete' || type === 'project_revision' ? '' : data.clientEmail, type === 'files_sent' && !data.success)}`);
    const { error } = await sendEmail({
      kind: 'internal',
      to: NOTIFY_EMAILS,
      subject,
      html,
      projectId: rawData.projectId,
      clientId: rawData.clientId,
      sentBy: admin.user_id
    });

    if (error) {
      console.error('Notification email error:', error);
      return res.status(500).json({ error: error.message });
    }

    return res.status(200).json({ success: true });
  } catch (error) {
    console.error('Notification error:', error);
    return res.status(500).json({ error: 'Failed to send notification' });
  }
}
