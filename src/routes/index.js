import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';
import * as auth from '../controllers/auth.controller.js';
import { searchUsers } from '../controllers/user.controller.js';
import * as chat from '../controllers/chat.controller.js';
import { uploadMedia } from '../controllers/upload.controller.js';

const r = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: true, legacyHeaders: false });

r.post('/auth/register', authLimiter, auth.register);
r.post('/auth/login', authLimiter, auth.login);
r.post('/auth/verify-otp', authLimiter, auth.verifyOtp);
r.get('/auth/me', requireAuth, auth.me);

r.get('/users/search', requireAuth, searchUsers);

r.get('/conversations', requireAuth, chat.listConversations);
r.post('/conversations', requireAuth, chat.openConversation);
r.get('/conversations/:id/messages', requireAuth, chat.getMessages);

r.post('/uploads', requireAuth, upload.single('file'), uploadMedia);

export default r;
