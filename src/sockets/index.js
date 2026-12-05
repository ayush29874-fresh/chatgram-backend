import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';

const online = new Map();  // userId -> Set<socketId>   (use the Redis adapter to scale beyond one node)
const inCall = new Map();  // userId -> peerId          (ringing or connected)
const plain = (doc) => JSON.parse(JSON.stringify(doc)); // ObjectId/Date -> JSON-safe
const MEDIA_HOST = 'https://res.cloudinary.com/';
const REACTIONS = new Set(['❤️', '😂', '😮', '😢', '👍', '🔥']);

export function registerSockets(io) {
  const emitTo = (userId, event, data) => io.to(`user:${userId}`).emit(event, data);
  const isOnline = (id) => online.has(String(id));
  const clearCall = (id) => {
    const peer = inCall.get(id);
    inCall.delete(id);
    if (peer) inCall.delete(peer);
    return peer;
  };

  io.use(async (socket, next) => {
    try {
      const { sub } = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      const user = await User.findById(sub).select('username avatarUrl isVerified').lean();
      if (!user?.isVerified) throw new Error('unauthorized');
      socket.data.user = { id: String(user._id), username: user.username, avatarUrl: user.avatarUrl };
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const me = socket.data.user;
    socket.join(`user:${me.id}`);

    // ---- presence ----
    const sockets = online.get(me.id) ?? new Set();
    sockets.add(socket.id);
    online.set(me.id, sockets);
    if (sockets.size === 1) socket.broadcast.emit('presence:update', { userId: me.id, online: true });
    socket.emit('presence:list', [...online.keys()]);

    // ---- messaging ----
    socket.on('message:send', async (data, ack) => {
      try {
        const { conversationId, type = 'text', text, mediaUrl, duration, waveform } = data ?? {};
        if (!['text', 'image', 'audio'].includes(type)) throw new Error('Bad message type');
        if (type === 'text' && !text?.trim()) throw new Error('Empty message');
        if (type !== 'text' && !String(mediaUrl).startsWith(MEDIA_HOST)) throw new Error('Invalid media');

        const conv = await Conversation.findOne({ _id: conversationId, participants: me.id });
        if (!conv) throw new Error('Conversation not found');
        const peerId = String(conv.participants.find((p) => String(p) !== me.id));
        const delivered = isOnline(peerId);

        const msg = await Message.create({
          conversation: conv._id, sender: me.id, type,
          text: text?.trim(), mediaUrl, duration,
          waveform: Array.isArray(waveform) ? waveform.slice(0, 64) : undefined,
          status: delivered ? 'delivered' : 'sent',
          deliveredAt: delivered ? new Date() : undefined,
        });
        await Conversation.updateOne({ _id: conv._id }, {
          lastMessage: msg._id, lastMessageAt: msg.createdAt, $inc: { [`unread.${peerId}`]: 1 },
        });

        const payload = plain(msg);
        emitTo(peerId, 'message:new', payload);
        socket.to(`user:${me.id}`).emit('message:new', payload); // sync sender's other tabs
        ack?.({ ok: true, message: payload });
      } catch (e) {
        ack?.({ ok: false, error: e.message });
      }
    });

    socket.on('message:read', async ({ conversationId } = {}) => {
      const conv = await Conversation.findOne({ _id: conversationId, participants: me.id }).lean();
      if (!conv) return;
      const readAt = new Date();
      await Message.updateMany(
        { conversation: conv._id, sender: { $ne: me.id }, status: { $ne: 'read' } },
        { status: 'read', readAt }
      );
      await Conversation.updateOne({ _id: conv._id }, { $set: { [`unread.${me.id}`]: 0 } });
      const peerId = String(conv.participants.find((p) => String(p) !== me.id));
      emitTo(peerId, 'message:read', { conversationId, readerId: me.id, readAt });
    });

    socket.on('typing', ({ to, conversationId, isTyping } = {}) => {
      if (to) emitTo(to, 'typing', { conversationId, userId: me.id, isTyping: !!isTyping });
    });

      // ---- reactions ----
    socket.on('message:react', async ({ messageId, emoji } = {}, ack) => {
      try {
        if (!REACTIONS.has(emoji)) throw new Error('Unsupported reaction');
        const msg = await Message.findById(messageId).select('conversation reactions').lean();
        if (!msg) throw new Error('Message not found');
        const conv = await Conversation.findOne({ _id: msg.conversation, participants: me.id }).lean();
        if (!conv) throw new Error('Not allowed');

        const mine = msg.reactions?.find((r) => String(r.user) === me.id);
        await Message.updateOne({ _id: msg._id }, { $pull: { reactions: { user: me.id } } });
        if (mine?.emoji !== emoji) { // same emoji again = remove; different emoji = replace
          await Message.updateOne({ _id: msg._id }, { $push: { reactions: { user: me.id, emoji } } });
        }
        const { reactions } = await Message.findById(msg._id).select('reactions').lean();
        const payload = plain({ messageId: msg._id, conversationId: msg.conversation, reactions });
        conv.participants.forEach((p) => emitTo(String(p), 'message:reaction', payload));
        ack?.({ ok: true });
      } catch (e) {
        ack?.({ ok: false, error: e.message });
      }
    });

    // ---- WebRTC signaling ----
    socket.on('call:offer', ({ to, offer, callType } = {}) => {
      if (!to || !offer) return;
      if (!isOnline(to)) return socket.emit('call:unavailable', { to });
      if (inCall.has(to) || inCall.has(me.id)) return socket.emit('call:busy', { to });
      inCall.set(me.id, to);
      inCall.set(to, me.id);
      emitTo(to, 'call:incoming', {
        from: { _id: me.id, username: me.username, avatarUrl: me.avatarUrl },
        offer, callType: callType === 'video' ? 'video' : 'audio',
      });
    });

    socket.on('call:answer', ({ to, answer } = {}) => {
      if (inCall.get(me.id) === to) emitTo(to, 'call:answered', { from: me.id, answer });
    });

    socket.on('call:ice', ({ to, candidate } = {}) => {
      if (inCall.get(me.id) === to) emitTo(to, 'call:ice', { from: me.id, candidate });
    });

    socket.on('call:reject', ({ to } = {}) => {
      if (inCall.get(me.id) === to) { clearCall(me.id); emitTo(to, 'call:rejected', { from: me.id }); }
    });

    socket.on('call:end', ({ to } = {}) => {
      if (inCall.get(me.id) === to) { clearCall(me.id); emitTo(to, 'call:ended', { from: me.id }); }
    });

    // ---- disconnect ----
    socket.on('disconnect', async () => {
      sockets.delete(socket.id);
      if (sockets.size > 0) return;
      online.delete(me.id);
      const lastSeen = new Date();
      await User.updateOne({ _id: me.id }, { lastSeen }).catch(() => {});
      io.emit('presence:update', { userId: me.id, online: false, lastSeen });
      const peer = clearCall(me.id);
      if (peer) emitTo(peer, 'call:ended', { from: me.id, reason: 'disconnected' });
    });
  });
}
