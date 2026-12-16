const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { monthInsight } = require('../controllers/insightController');
const authMiddleware = require('../middlewares/authMiddleware');

const router = express.Router();

router.use(authMiddleware);

// Cada resumo chama o Gemini, que tem cota e custo. O limite geral é por IP;
// este é por pessoa (depois do login, então a chave é o userId):
// 20 resumos por hora bastam para uso normal e travam abuso de uma conta só.
const insightLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => `user:${req.userId}`,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Você pediu muitos resumos seguidos. Tente de novo daqui a pouco.' },
});

router.post('/month', insightLimiter, monthInsight);

module.exports = router;
