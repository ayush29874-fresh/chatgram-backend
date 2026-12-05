import mongoose from 'mongoose';

const messageSchema = new mongoose.Schema(
  {
    conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['text', 'image', 'audio'], default: 'text' },
    text: { type: String, maxlength: 4000 },
    mediaUrl: String,
    duration: Number,          // seconds (audio)
    waveform: [Number],        // 0..1 peaks (audio)
    status: { type: String, enum: ['sent', 'delivered', 'read'], default: 'sent' },
        // one reaction per user per message
    reactions: [{ _id: false, user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, emoji: String }],
    deliveredAt: Date,
    readAt: Date,
  },
  { timestamps: true }
);
messageSchema.index({ conversation: 1, createdAt: -1 });

export const Message = mongoose.model('Message', messageSchema);
