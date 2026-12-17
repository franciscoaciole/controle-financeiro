const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  changePassword,
  deleteAccount,
  logoutAll,
  getShortcutKey,
  rotateShortcutKey,
  checkShortcutKey,
} = require('../controllers/accountController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

// Pedem a senha: limite próprio contra tentativa e erro com um token roubado
const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' },
});

// Conferir a chave do atalho: por pessoa, contra quem tenta adivinhar
const shortcutCheckLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => `user:${req.userId}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' },
});

router.use(authMiddleware);
router.put('/password', passwordLimiter, changePassword);
router.delete('/', passwordLimiter, deleteAccount);
router.post('/logout-all', logoutAll);
router.get('/shortcut-key', getShortcutKey);
router.post('/shortcut-key', rotateShortcutKey);
router.post('/shortcut-key/check', shortcutCheckLimiter, checkShortcutKey);

module.exports = router;
