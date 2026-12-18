const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { transcribe } = require('../controllers/voiceController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Cada fala usa a cota grátis do Gemini, que é dividida por todo mundo.
// Por pessoa: 40 falas por hora dão para registrar o dia inteiro e travam abuso.
const voiceLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 40,
  keyGenerator: (req) => `user:${req.userId}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas falas seguidas. Use o teclado e tente daqui a pouco.', code: 'limit' },
});

// Áudio cru, até 600 KB (o app corta em 15 s, que dá bem menos que isso)
router.post(
  '/transcribe',
  voiceLimiter,
  express.raw({ type: 'audio/*', limit: '600kb' }),
  transcribe,
);

module.exports = router;
