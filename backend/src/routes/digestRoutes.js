const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { getSettings, updateSettings, preview, unsubscribe } = require('../controllers/digestController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Descadastro vem de um link de e-mail: não exige login, mas tem limite próprio
const unsubscribeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde alguns minutos.' },
});
router.post('/unsubscribe', unsubscribeLimiter, unsubscribe);

router.get('/settings', authMiddleware, getSettings);
router.put('/settings', authMiddleware, updateSettings);
router.get('/preview', authMiddleware, preview);

module.exports = router;
