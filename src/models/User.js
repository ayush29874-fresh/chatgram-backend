import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    username: {
      type: String, required: true, unique: true, lowercase: true, trim: true,
      match: /^[a-z0-9._]{3,30}$/,
    },
    avatarUrl: String,
    isVerified: { type: Boolean, default: false },
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);
