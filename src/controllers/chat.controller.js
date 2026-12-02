import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { asyncHandler, httpError } from '../middleware/error.js';

const populate = [
  { path: 'participants', select: 'username avatarUrl lastSeen' },
  { path: 'lastMessage' },
];

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ participants: req.userId, lastMessage: { $exists: true } })
    .sort({ lastMessageAt: -1 }).populate(populate).lean();
  res.json({ conversations });
});

export const openConversation = asyncHandler(async (req, res) => {
  const other = String(req.body.userId || '');
  if (!other || other === req.userId) throw httpError(400, 'Invalid user');
  const key = [req.userId, other].sort().join('_');
  await Conversation.updateOne(
    { participantsKey: key },
    { $setOnInsert: { participants: [req.userId, other], participantsKey: key } },
    { upsert: true }
  );
  const conversation = await Conversation.findOne({ participantsKey: key }).populate(populate).lean();
  res.json({ conversation });
});

export const getMessages = asyncHandler(async (req, res) => {
  const conv = await Conversation.findOne({ _id: req.params.id, participants: req.userId }).lean();
  if (!conv) throw httpError(404, 'Conversation not found');
  const limit = Math.min(Number(req.query.limit) || 50, 100);
  const filter = { conversation: conv._id };
  if (req.query.before) filter.createdAt = { $lt: new Date(String(req.query.before)) };
  const messages = await Message.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  res.json({ messages: messages.reverse(), hasMore: messages.length === limit });
});
