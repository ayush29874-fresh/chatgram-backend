import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT || 587),
  secure: Number(process.env.SMTP_PORT) === 465,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

export async function sendOtpEmail(to, code) {
  const ttl = process.env.OTP_TTL_MINUTES || 10;
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to,
    subject: `${code} is your Chatgram code`,
    text: `Your verification code is ${code}. It expires in ${ttl} minutes.`,
    html: `<div style="font-family:sans-serif"><p>Your verification code:</p>
           <p style="font-size:32px;letter-spacing:6px;font-weight:700">${code}</p>
           <p>It expires in ${ttl} minutes. If you didn't request it, ignore this email.</p></div>`,
  });
}
