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
  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  const user = String(process.env.SMTP_USER || '').trim();
  // Google displays App Passwords in groups; SMTP expects the same 16 characters without spaces.
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error('Customer email address is invalid.');
  }

  const code = String(otp || '');
  if (!/^\d{6}$/.test(code)) throw new Error('Invalid OTP payload.');
  const message = buildMessage(code, purpose);

  // Booking OTPs are deliberately sent through the configured Gmail SMTP account only.
  // Do not accept Resend's test-sender 2xx response as proof of customer delivery.
  return sendWithSmtp({ recipient, message });
}
