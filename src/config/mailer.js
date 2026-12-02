import nodemailer from 'nodemailer';

const ttl = () => process.env.OTP_TTL_MINUTES || 10;
const subjectFor = (code) => `${code} is your Chatgram code`;
const textFor = (code) => `Your verification code is ${code}. It expires in ${ttl()} minutes.`;
const htmlFor = (code) => `<div style="font-family:sans-serif"><p>Your verification code:</p>
  <p style="font-size:32px;letter-spacing:6px;font-weight:700">${code}</p>
  <p>It expires in ${ttl()} minutes. If you didn't request it, ignore this email.</p></div>`;

// HTTPS API (port 443) - works on hosts that block SMTP ports, e.g. Render free tier
async function sendViaBrevo(to, code) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: process.env.MAIL_FROM_NAME || 'Chatgram', email: process.env.MAIL_FROM_EMAIL },
      to: [{ email: to }],
      subject: subjectFor(code),
      textContent: textFor(code),
      htmlContent: htmlFor(code),
    }),
  });
  if (!res.ok) throw new Error(`Brevo ${res.status}: ${await res.text()}`);
}

// SMTP fallback for local development
let transporter;
async function sendViaSmtp(to, code) {
  transporter ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transporter.sendMail({ from: process.env.MAIL_FROM, to, subject: subjectFor(code), text: textFor(code), html: htmlFor(code) });
}

export const sendOtpEmail = (to, code) =>
  process.env.BREVO_API_KEY ? sendViaBrevo(to, code) : sendViaSmtp(to, code);