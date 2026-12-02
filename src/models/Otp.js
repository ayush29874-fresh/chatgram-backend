import mongoose from 'mongoose';

const otpSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  // TTL index: Mongo deletes the document once expiresAt passes
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});

export const Otp = mongoose.model('Otp', otpSchema);
