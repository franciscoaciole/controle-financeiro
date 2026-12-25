const express = require('express');
const { rateLimit } = require('express-rate-limit');
const {
  changePassword,
  deleteAccount,
  logoutAll,
  getShortcutKey,
  rotateShortcutKey,
  checkShortcutKey,
  updateLanguage,
} = require('../controllers/accountController');
const { getProfile, updateProfile, getAvatar, putAvatar, deleteAvatar } = require('../controllers/profileController');
const { MAX_AVATAR_BYTES } = require('../lib/profile');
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

// Trocar a foto: por pessoa, para ninguém usar o envio como depósito de arquivo
const avatarLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.userId}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas trocas de foto seguidas. Tente daqui a pouco.' },
});

// Só WebP ou JPEG (o app reduz para 256 px antes de mandar)
function imageOnly(req, res, next) {
  if (!req.is(['image/webp', 'image/jpeg'])) {
    return res.status(415).json({ error: 'Mande a foto em WebP ou JPEG.' });
  }
  return next();
}

router.use(authMiddleware);
router.get('/profile', getProfile);
router.put('/profile', updateProfile);
router.get('/avatar', getAvatar);
router.put(
  '/avatar',
  avatarLimiter,
  imageOnly,
  express.raw({ type: ['image/webp', 'image/jpeg'], limit: MAX_AVATAR_BYTES }),
  putAvatar,
);
router.delete('/avatar', deleteAvatar);
router.put('/password', passwordLimiter, changePassword);
router.delete('/', passwordLimiter, deleteAccount);
router.post('/logout-all', logoutAll);
router.put('/language', updateLanguage);
router.get('/shortcut-key', getShortcutKey);
router.post('/shortcut-key', rotateShortcutKey);
router.post('/shortcut-key/check', shortcutCheckLimiter, checkShortcutKey);

module.exports = router;
