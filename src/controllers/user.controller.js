import { User } from '../models/User.js';
import { asyncHandler } from '../middleware/error.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const searchUsers = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (q.length < 2) return res.json({ users: [] });
  const users = await User.find({
    isVerified: true,
    _id: { $ne: req.userId },
    // username: prefix match (index-friendly); email: exact match only, so emails can't be enumerated
    $or: [{ username: new RegExp('^' + escapeRe(q)) }, { email: q }],
  }).select('username avatarUrl lastSeen').limit(20).lean();
  res.json({ users });
});
