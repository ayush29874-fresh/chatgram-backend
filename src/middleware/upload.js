import multer from 'multer';

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = /^(image|audio|video)\//.test(file.mimetype); // MediaRecorder webm may be tagged video/webm
    cb(ok ? null : new Error('Only image and audio files are allowed'), ok);
  },
});
