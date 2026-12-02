import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Otp } from '../models/Otp.js';
import { sendOtpEmail } from '../config/mailer.js';
import { asyncHandler, httpError } from '../middleware/error.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-z0-9._]{3,30}$/;
const ttlMs = () => Number(process.env.OTP_TTL_MINUTES || 10) * 60_000;

async function issueOtp(email) {
  const existing = await Otp.findOne({ email });
  // 30s resend cooldown
  if (existing && existing.expiresAt.getTime() - Date.now() > ttlMs() - 30_000) {
    throw httpError(429, 'Please wait 30 seconds before requesting another code');
  }
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 8);
  await Otp.findOneAndUpdate(
    { email },
    { codeHash, expiresAt: new Date(Date.now() + ttlMs()), attempts: 0 },
    { upsert: true }
  );
  await sendOtpEmail(email, code);
}

export const register = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const username = String(req.body.username || '').toLowerCase().trim();
  if (!EMAIL_RE.test(email)) throw httpError(400, 'Enter a valid email');
  if (!USERNAME_RE.test(username)) throw httpError(400, 'Username: 3–30 chars, letters, numbers, . and _');

  const byEmail = await User.findOne({ email });
  const byName = await User.findOne({ username });
  if (byEmail?.isVerified) throw httpError(409, 'Email already registered. Log in instead.');
  if (byName && (!byEmail || String(byName._id) !== String(byEmail._id))) throw httpError(409, 'Username already taken');

  if (byEmail) { byEmail.username = username; await byEmail.save(); } // unverified retry
  else await User.create({ email, username });

  await issueOtp(email);
  res.status(201).json({ message: 'Code sent' });
});

export const login = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  if (!(await User.exists({ email }))) throw httpError(404, 'No account with that email. Sign up first.');
  await issueOtp(email);
  res.json({ message: 'Code sent' });
});

export const verifyOtp = asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase().trim();
  const code = String(req.body.code || '').trim();
  const otp = await Otp.findOne({ email });
  if (!otp || otp.expiresAt < new Date()) throw httpError(400, 'Code expired. Request a new one.');
  if (otp.attempts >= 5) { await otp.deleteOne(); throw httpError(429, 'Too many attempts. Request a new code.'); }

  if (!(await bcrypt.compare(code, otp.codeHash))) {
    otp.attempts += 1; await otp.save();
    throw httpError(400, 'Incorrect code');
  }
  await otp.deleteOne();

  const user = await User.findOneAndUpdate({ email }, { isVerified: true }, { new: true });
  if (!user) throw httpError(404, 'User not found');
  const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '7d' });
  res.json({ token, user });
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw httpError(401, 'User not found');
  res.json({ user });
});
