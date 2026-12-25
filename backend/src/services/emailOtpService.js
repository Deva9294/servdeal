import nodemailer from 'nodemailer';

const BRAND = 'ServDeal';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

const buildMessage = (otp, purpose) => {
  const label = purpose === 'service-start'
    ? 'service start'
    : purpose === 'service-completion'
      ? 'service completion'
      : 'account verification';
  const expiryMinutes = purpose === 'service-completion' ? 60 : purpose === 'service-start' ? 30 : Number(process.env.OTP_EXPIRE_MINUTES || 10);
  const safeCode = escapeHtml(otp);
  return {
    subject: `${BRAND} - Your ${label} OTP`,
    text: `Your ${BRAND} ${label} OTP is ${otp}. It is valid for ${expiryMinutes} minutes. Do not share this code with anyone.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0b1f4d"><h2>${BRAND}</h2><p>Your ${label} verification code is:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 0">${safeCode}</div><p>This code is valid for ${expiryMinutes} minutes. Never share it with anyone.</p></div>`,
  };
};

async function sendWithSmtp({ recipient, message }) {
  const host = String(process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const user = String(process.env.SMTP_USER || '').trim().toLowerCase();
  // Google displays App Passwords in groups; SMTP expects the 16 characters without spaces.
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
  if (!user || !pass) {
    const error = new Error('SMTP_USER and SMTP_PASS must both be configured.');
    error.code = 'SMTP_CONFIG';
    throw error;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
    const error = new Error('SMTP_USER must be the Gmail address used to create the App Password.');
    error.code = 'SMTP_USER_INVALID';
    throw error;
  }

  // Gmail only permits authenticated sender identities. Ignore a mismatched
  // SMTP_FROM alias rather than allowing it to cause a silent sender rejection.
  const configuredFrom = String(process.env.SMTP_FROM || '').trim();
  const fromAddress = configuredFrom.match(/<([^>]+)>/)?.[1] || configuredFrom;
  const from = fromAddress.toLowerCase() === user
    ? configuredFrom
    : `ServDeal <${user}>`;

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: String(process.env.SMTP_SECURE ?? (port === 465)).toLowerCase() === 'true',
    auth: { user, pass },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 20000,
  });

  try {
    // Verify authentication before reporting any successful OTP delivery.
    await transporter.verify();
    const info = await transporter.sendMail({ from, to: recipient, ...message });
    if (!info.accepted?.length || info.rejected?.length) {
      const error = new Error('Gmail did not accept the OTP recipient.');
      error.code = 'SMTP_RECIPIENT_REJECTED';
      throw error;
    }
    return { success: true, provider: 'smtp', messageId: info.messageId };
  } finally {
    transporter.close();
  }
}

export async function sendOtpEmail(email, otp, purpose = 'verification') {
  const recipient = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    const error = new Error('Customer email address is invalid.');
    error.code = 'INVALID_RECIPIENT';
    throw error;
  }

  const code = String(otp || '');
  if (!/^\d{6}$/.test(code)) {
    const error = new Error('Invalid OTP payload.');
    error.code = 'INVALID_OTP';
    throw error;
  }
  const message = buildMessage(code, purpose);

  // Booking OTPs use the configured Gmail SMTP account only. Resend's
  // onboarding test sender is intentionally not treated as customer delivery.
  return sendWithSmtp({ recipient, message });
}


const notificationHtmlEscape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

export async function sendNotificationEmail(email, title, body) {
  const recipient = String(email || '').trim().toLowerCase();
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient)) {
    const error = new Error('Notification email address is invalid.');
    error.code = 'INVALID_RECIPIENT';
    throw error;
  }
  const safeTitle = notificationHtmlEscape(title || 'Account notification');
  const safeBody = notificationHtmlEscape(body || '');
  return sendWithSmtp({
    recipient,
    message: {
      subject: `ServDeal - ${String(title || 'Notification').slice(0, 120)}`,
      text: `${String(title || 'ServDeal notification')}\\n\\n${String(body || '')}\\n\\nServDeal - Fixing Problems, Delivering Trust`,
      html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;padding:24px;color:#0b1f4d"><h2 style="color:#ff7a00">ServDeal</h2><h3>${safeTitle}</h3><p style="line-height:1.6">${safeBody}</p><hr style="border:0;border-top:1px solid #e5e7eb;margin:24px 0"><small>Fixing Problems, Delivering Trust</small></div>`,
    },
  });
}
