const BRAND = 'ServDeal';

const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

export async function sendOtpEmail(email, otp, purpose = 'verification') {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.OTP_EMAIL_FROM || process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) {
    throw new Error('Email OTP is not configured. Set RESEND_API_KEY and OTP_EMAIL_FROM.');
  }

  const recipient = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error('Customer email address is invalid.');
  }

  const code = String(otp || '');
  if (!/^\d{6}$/.test(code)) throw new Error('Invalid OTP payload.');

  const label = purpose === 'service-start'
    ? 'service start'
    : purpose === 'service-completion'
      ? 'service completion'
      : 'account verification';
  const expiryMinutes = purpose === 'service-completion' ? 60 : purpose === 'service-start' ? 30 : Number(process.env.OTP_EXPIRE_MINUTES || 10);
  const safeCode = escapeHtml(code);
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      subject: `${BRAND} - Your ${label} OTP`,
      text: `Your ${BRAND} ${label} OTP is ${code}. It is valid for ${expiryMinutes} minutes. Do not share this code with anyone.`,
      html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0b1f4d"><h2>${BRAND}</h2><p>Your ${label} verification code is:</p><div style="font-size:32px;font-weight:700;letter-spacing:8px;padding:16px 0">${safeCode}</div><p>This code is valid for ${expiryMinutes} minutes. Never share it with anyone.</p></div>`,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || data.name || `Resend email request failed with status ${response.status}`);
  }
  return { success: true, provider: 'resend', id: data.id };
}
