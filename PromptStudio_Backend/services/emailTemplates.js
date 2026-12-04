// Email templates. All user-supplied values go through esc() — never interpolate raw input into HTML.

const esc = (value) =>
    String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const multiline = (value) => esc(value).replace(/\n/g, '<br>');

const APP_URL = () => process.env.CLIENT_URL || 'https://thepromptstudio.vercel.app';

// Shared shell: plain, readable, brand cobalt accent. Table layout for email-client compatibility.
const layout = ({ preheader = '', body }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>PromptStudio</title>
</head>
<body style="margin:0;padding:0;background:#F4F5F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#141821;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F4F5F7;padding:32px 16px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">
      <tr><td style="padding:0 4px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0"><tr>
          <td style="width:28px;height:28px;background:#2F4BFF;border-radius:7px;color:#fff;font-weight:700;font-size:14px;text-align:center;line-height:28px;">&gt;</td>
          <td style="padding-left:10px;font-size:16px;font-weight:600;color:#141821;">PromptStudio</td>
        </tr></table>
      </td></tr>
      <tr><td style="background:#FFFFFF;border:1px solid #E2E5EB;border-radius:12px;padding:28px;font-size:15px;line-height:1.6;">
        ${body}
      </td></tr>
      <tr><td style="padding:16px 4px;font-size:12px;color:#6B7180;">
        © ${new Date().getFullYear()} PromptStudio · <a href="${APP_URL()}" style="color:#6B7180;">${APP_URL().replace(/^https?:\/\//, '')}</a>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

const quote = (html) =>
    `<div style="margin:16px 0;padding:14px 16px;background:#F4F5F7;border:1px solid #E2E5EB;border-radius:8px;">${html}</div>`;

const button = (href, label) =>
    `<a href="${esc(href)}" style="display:inline-block;background:#2F4BFF;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px;">${esc(label)}</a>`;

const contactConfirmation = ({ name, subject }) => ({
    subject: 'We received your message',
    html: layout({
        preheader: 'Thanks for getting in touch. We usually reply within one business day.',
        body: `
          <h1 style="margin:0 0 12px;font-size:20px;">Thanks, ${esc(name)}.</h1>
          <p style="margin:0 0 8px;">We received your message and will reply to this address, usually within one business day.</p>
          ${quote(`<strong>Subject:</strong> ${esc(subject)}`)}
          <p style="margin:0;color:#6B7180;font-size:13px;">You don't need to do anything else. If you think of more details, reply to this email.</p>`
    }),
    text: `Thanks, ${name}.\n\nWe received your message ("${subject}") and will reply to this address, usually within one business day.\n\n— PromptStudio`
});

const contactAdminNotification = ({ contact }) => ({
    subject: `New message: ${contact.subject}`,
    html: layout({
        preheader: `${contact.name} wrote via the contact form`,
        body: `
          <h1 style="margin:0 0 16px;font-size:18px;">New contact message</h1>
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;font-size:14px;">
            <tr><td style="padding:4px 12px 4px 0;color:#6B7180;width:80px;">From</td><td>${esc(contact.name)} &lt;${esc(contact.email)}&gt;</td></tr>
            <tr><td style="padding:4px 12px 4px 0;color:#6B7180;">Subject</td><td>${esc(contact.subject)}</td></tr>
            <tr><td style="padding:4px 12px 4px 0;color:#6B7180;">Received</td><td>${esc(new Date(contact.createdAt).toUTCString())}</td></tr>
          </table>
          ${quote(multiline(contact.message))}
          <p style="margin:20px 0 0;">${button(`${APP_URL()}/admin?tab=messages`, 'Open in admin console')}</p>
          <p style="margin:12px 0 0;color:#6B7180;font-size:13px;">Reply to this email to answer ${esc(contact.name)} directly.</p>`
    }),
    text: `New contact message\n\nFrom: ${contact.name} <${contact.email}>\nSubject: ${contact.subject}\n\n${contact.message}\n\nOpen: ${APP_URL()}/admin?tab=messages`
});

const contactReply = ({ name, replyMessage, originalSubject }) => ({
    subject: `Re: ${originalSubject}`,
    html: layout({
        preheader: String(replyMessage).slice(0, 90),
        body: `
          <p style="margin:0 0 12px;">Hi ${esc(name)},</p>
          <div style="margin:0 0 16px;">${multiline(replyMessage)}</div>
          <p style="margin:0;">The PromptStudio team</p>
          <p style="margin:20px 0 0;color:#6B7180;font-size:13px;">In reply to your message “${esc(originalSubject)}”.</p>`
    }),
    text: `Hi ${name},\n\n${replyMessage}\n\nThe PromptStudio team\n\nIn reply to your message "${originalSubject}".`
});

const testEmail = () => ({
    subject: 'PromptStudio email test',
    html: layout({
        preheader: 'Brevo is connected.',
        body: `
          <h1 style="margin:0 0 12px;font-size:20px;">Email is working</h1>
          <p style="margin:0;">This test was sent from the PromptStudio admin console through Brevo at ${esc(new Date().toUTCString())}.</p>`
    }),
    text: `Email is working. Sent from the PromptStudio admin console through Brevo at ${new Date().toUTCString()}.`
});

module.exports = { contactConfirmation, contactAdminNotification, contactReply, testEmail, esc };
