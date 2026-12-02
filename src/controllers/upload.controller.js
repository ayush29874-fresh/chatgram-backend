import cloudinary from '../config/cloudinary.js';
import { asyncHandler, httpError } from '../middleware/error.js';

export const uploadMedia = asyncHandler(async (req, res) => {
  if (!req.file) throw httpError(400, 'No file');
  const result = await new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder: 'chatgram', resource_type: 'auto' }, (err, r) => (err ? reject(err) : resolve(r)))
      .end(req.file.buffer);
  });
  res.status(201).json({ url: result.secure_url, bytes: result.bytes, duration: result.duration });
});
