import { sendEmailOtp } from './emailService.js';

/** Booking OTPs use the verified Resend sender; no SMTP connection is attempted. */
export async function sendOtpEmail(email, otp, purpose = 'verification') {
  const sent = await sendEmailOtp(email, 'ServDeal customer', otp, purpose);
  return { success: Boolean(sent), provider: 'resend' };
}
