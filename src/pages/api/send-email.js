import { Resend } from 'resend';
import { getRequestAdmin, escapeHtml } from '../../server/security';

const resend = new Resend(process.env.RESEND_API_KEY);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const admin = await getRequestAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Not signed in as an admin', errorType: 'auth_error' });
  }

  try {
    const { to, projectName: rawProjectName, clientName: rawClientName, magicLinkToken, expiresAt, files, pendingFiles, previouslySentFiles, isResend: isResendEmail, isRevision, message: rawMessage } = req.body;
    // Optional personal note from us, shown near the top of the email
    const message = typeof rawMessage === 'string' ? rawMessage.trim().slice(0, 2000) : '';
    const messageHtml = escapeHtml(message).replace(/\n/g, '<br>');
    // Plain-text versions for the subject line and text email, escaped versions for HTML
    const projectName = rawProjectName;
    const clientName = rawClientName;
    const projectNameHtml = escapeHtml(rawProjectName);
    const clientNameHtml = escapeHtml(rawClientName);

    // Handle both single email (string) and multiple emails (array)
    const recipients = Array.isArray(to) ? to : [to];
    
    // Validate required fields
    if (!recipients.length || !projectName || !magicLinkToken) {
      return res.status(400).json({ 
        error: 'Missing required fields',
        errorType: 'validation',
        details: 'Email, project name, and magic link token are required'
      });
    }

    // Basic email validation for all recipients
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const invalidEmails = recipients.filter(email => !emailRegex.test(email));
    if (invalidEmails.length > 0) {
      return res.status(400).json({ 
        error: 'Invalid email format',
        errorType: 'invalid_email',
        details: `Invalid email(s): ${invalidEmails.join(', ')}`
      });
    }

    // Check for obviously fake/test domains
    const fakeDomains = ['test.com', 'example.com', 'fake.com', 'asdf.com', 'asd.com'];
    const suspiciousEmails = recipients.filter(email => {
      const domain = email.split('@')[1]?.toLowerCase();
      return fakeDomains.includes(domain);
    });
    if (suspiciousEmails.length > 0) {
      return res.status(400).json({
        error: 'Suspicious email domain',
        errorType: 'suspicious_email',
        details: `Suspicious email(s): ${suspiciousEmails.join(', ')}`
      });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const downloadUrl = `${appUrl}/download/${encodeURIComponent(magicLinkToken)}`;

    const newFileList = files?.length ? files.map(f => `• ${f.type}`).join('\n') : '';
    const pendingFileList = pendingFiles?.length ? pendingFiles.map(f => `• ${f.type}`).join('\n') : '';
    const previousFileList = previouslySentFiles?.length ? previouslySentFiles.map(f => `• ${f.type}`).join('\n') : '';
    const newFileListHtml = escapeHtml(newFileList);
    const pendingFileListHtml = escapeHtml(pendingFileList);
    const previousFileListHtml = escapeHtml(previousFileList);
    
    const subject = isResendEmail 
      ? `📎 Download link renewed: ${projectName}`
      : isRevision
        ? `Revised files ready: ${projectName}`
        : `Your files are ready: ${projectName}`;

    // Links last 3 months; show the real date when we have it
    const expiry = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 90 * 86400000);
    const expiryText = `This link works until ${expiry.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Australia/Perth' })}.`;
    const noReplyText = "This email comes from a no-reply address, so replies may not be seen. For questions, email us at contact@dxtr.au.";
    
    const headerText = isResendEmail 
      ? '📁 New Download Link'
      : '📁 Your Files Are Ready';
    
    const introText = isResendEmail
      ? `Here's a fresh download link for your files for <strong>${projectNameHtml}</strong>:`
      : isRevision
        ? `Your revised files for <strong>${projectNameHtml}</strong> are ready for download:`
        : `Your files for <strong>${projectNameHtml}</strong> are ready for download:`;

    const { data, error } = await resend.emails.send({
      from: '"No Reply @ DXTR" <noreply@send.dxtr.au>',
      replyTo: ['contact@dxtr.au'],
      to: recipients,
      subject,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
        </head>
        <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="background: linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%); padding: 30px; border-radius: 12px 12px 0 0;">
            <h1 style="color: white; margin: 0; font-size: 24px;">${headerText}</h1>
          </div>
          
          <div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 10px 15px; margin: 0; font-size: 13px; color: #92400e;">
            <strong>Please don't reply to this email.</strong> It's sent from a no-reply address. Questions? Email <a href="mailto:contact@dxtr.au" style="color: #7c3aed;">contact@dxtr.au</a>.
          </div>

          <div style="background: #f9fafb; padding: 30px; border: 1px solid #e5e7eb; border-top: none; border-radius: 0 0 12px 12px;">
            <p style="margin-top: 0;">Hi ${clientNameHtml},</p>
            
            <p>${introText}</p>
            
            ${message ? `
            <div style="background: white; padding: 15px; border-radius: 8px; border-left: 4px solid #7c3aed; margin: 20px 0;">
              <p style="margin: 0;">${messageHtml}</p>
            </div>
            ` : ''}
            
            ${newFileList ? `
            <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #10b981; margin: 20px 0;">
              <p style="margin: 0; color: #059669; font-size: 14px;"><strong>${isResendEmail ? '📦 Available for download:' : '🆕 New files ready:'}</strong></p>
              <p style="margin: 10px 0 0 0; white-space: pre-line;">${newFileListHtml}</p>
            </div>
            ` : ''}
            
            ${previouslySentFiles?.length ? `
            <div style="background: white; padding: 15px; border-radius: 8px; border: 1px solid #e5e7eb; margin: 20px 0;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;"><strong>📦 Previously sent (also available):</strong></p>
              <p style="margin: 10px 0 0 0; white-space: pre-line; color: #6b7280;">${previousFileListHtml}</p>
            </div>
            ` : ''}
            
            ${pendingFiles?.length ? `
            <div style="background: #f3f4f6; padding: 15px; border-radius: 8px; border: 1px solid #d1d5db; margin: 20px 0;">
              <p style="margin: 0; color: #6b7280; font-size: 14px;"><strong>⏳ Still in progress:</strong></p>
              <p style="margin: 10px 0 0 0; white-space: pre-line; color: #9ca3af;">${pendingFileListHtml}</p>
              <p style="margin: 10px 0 0 0; font-size: 12px; color: #9ca3af;">We'll send another email when these are ready.</p>
            </div>
            ` : ''}
            
            <a href="${downloadUrl}" style="display: inline-block; background: #7c3aed; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; margin: 10px 0;">
              📥 Download Files
            </a>
            
            <p style="color: #6b7280; font-size: 14px; margin-top: 30px;">
              ${expiryText}
            </p>
            
            <div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 12px 15px; border-radius: 8px; margin-top: 20px;">
              <p style="margin: 0; color: #92400e; font-size: 13px;">
                <strong>📧 Please don't reply.</strong> This email comes from a no-reply address, so replies may not be seen. For questions, email us at <a href="mailto:contact@dxtr.au" style="color: #7c3aed;">contact@dxtr.au</a>
              </p>
            </div>
          </div>
          
          <p style="text-align: center; color: #9ca3af; font-size: 12px; margin-top: 20px;">
            Sent via Project Manager
          </p>
        </body>
        </html>
      `,
      text: `
PLEASE DON'T REPLY: this email comes from a no-reply address.

Hi ${clientName},

${isResendEmail ? `Here's a fresh download link for your files for ${projectName}:` : isRevision ? `Your revised files for ${projectName} are ready for download:` : `Your files for ${projectName} are ready for download:`}
${message ? `\n${message}\n` : ''}
New files ready:
${newFileList}
${previouslySentFiles?.length ? `
Previously sent (also available):
${previousFileList}
` : ''}${pendingFiles?.length ? `
Still in progress:
${pendingFileList}
We'll send another email when these are ready.
` : ''}
Download here: ${downloadUrl}

${expiryText}

${noReplyText}
      `.trim()
    });

    if (error) {
      console.error('Resend API error:', error);
      
      let errorType = 'api_error';
      let errorDetails = error.message || 'Unknown error';
      const errorMsg = (error.message || '').toLowerCase();
      
      if (errorMsg.includes('rate limit') || errorMsg.includes('too many') || error.statusCode === 429) {
        errorType = 'rate_limit';
        errorDetails = 'Email rate limit exceeded. Wait a few minutes.';
      } else if (errorMsg.includes('validation') || errorMsg.includes('invalid email')) {
        errorType = 'invalid_email';
        errorDetails = 'The email address is invalid or does not exist.';
      } else if (errorMsg.includes('not verified') || errorMsg.includes('domain') || errorMsg.includes('sender')) {
        errorType = 'domain_error';
        errorDetails = 'Email sender domain not verified. Contact admin.';
      } else if (errorMsg.includes('api key') || errorMsg.includes('unauthorized') || error.statusCode === 401) {
        errorType = 'auth_error';
        errorDetails = 'Email service auth failed. API key invalid/expired.';
      } else if (errorMsg.includes('quota') || errorMsg.includes('limit exceeded') || errorMsg.includes('account')) {
        errorType = 'account_limit';
        errorDetails = 'Email account limit reached. Check Resend dashboard.';
      } else if (errorMsg.includes('payment') || errorMsg.includes('billing') || error.statusCode === 402) {
        errorType = 'billing_error';
        errorDetails = 'Email service billing issue. Check payment status.';
      } else if (error.statusCode === 403) {
        errorType = 'account_suspended';
        errorDetails = 'Email sending blocked. Account may be suspended.';
      } else if (error.statusCode === 503 || error.statusCode === 502) {
        errorType = 'service_unavailable';
        errorDetails = 'Email service temporarily unavailable. Try again.';
      }
      
      return res.status(500).json({ error: errorDetails, errorType, originalError: error.message });
    }

    return res.status(200).json({ success: true, emailId: data.id });
  } catch (error) {
    console.error('Email send error:', error);
    
    let errorType = 'unknown';
    let errorDetails = 'Failed to send email';
    
    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      errorType = 'network_error';
      errorDetails = 'Could not connect to email service.';
    } else if (error.code === 'ETIMEDOUT') {
      errorType = 'timeout';
      errorDetails = 'Email service timed out. Try again.';
    } else if (error.message) {
      errorDetails = error.message;
    }
    
    return res.status(500).json({ error: errorDetails, errorType, originalError: error.message });
  }
}
