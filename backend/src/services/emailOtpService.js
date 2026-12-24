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

async function sendWithResend({ recipient, from, apiKey, message }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from, to: [recipient], ...message }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.name || `Resend request failed with status ${response.status}`);
  return { success: true, provider: 'resend', id: data.id };
}

async function sendWithSmtp({ recipient, message }) {
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const from = process.env.SMTP_FROM || user;
  if (!user || !pass) throw new Error('Gmail SMTP is not configured. Set SMTP_USER and SMTP_PASS.');
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: String(process.env.SMTP_SECURE ?? (port === 465)).toLowerCase() === 'true',
    auth: { user, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const info = await transporter.sendMail({ from, to: recipient, ...message });
  return { success: true, provider: 'smtp', messageId: info.messageId };
}

export async function sendOtpEmail(email, otp, purpose = 'verification') {
  const recipient = String(email || '').trim().toLowerCase();
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recipient)) {
    throw new Error('Customer email address is invalid.');
  }

  const code = String(otp || '');
  if (!/^\\d{6}$/.test(code)) throw new Error('Invalid OTP payload.');
  const message = buildMessage(code, purpose);
  const failures = [];

  const apiKey = process.env.RESEND_API_KEY;
  const resendFrom = process.env.OTP_EMAIL_FROM || process.env.RESEND_FROM_EMAIL;
  if (apiKey && resendFrom) {
    try {
      return await sendWithResend({ recipient, from: resendFrom, apiKey, message });
    } catch (error) {
      failures.push(`Resend: ${error?.message || 'delivery failed'}`);
    }
  }

  if (process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      return await sendWithSmtp({ recipient, message });
    } catch (error) {
      failures.push(`SMTP: ${error?.message || 'delivery failed'}`);
    }
  }

  if (!apiKey || !resendFrom) failures.push('Resend is not configured');
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) failures.push('Gmail SMTP is not configured');
  throw new Error(`Email OTP delivery failed. ${failures.join('; ')}`);
}
