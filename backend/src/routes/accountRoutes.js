const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { changePassword, deleteAccount, logoutAll } = require('../controllers/accountController');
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

router.use(authMiddleware);
router.put('/password', passwordLimiter, changePassword);
router.delete('/', passwordLimiter, deleteAccount);
router.post('/logout-all', logoutAll);

module.exports = router;
