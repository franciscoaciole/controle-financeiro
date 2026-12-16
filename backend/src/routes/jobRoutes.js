const express = require('express');
const { rateLimit } = require('express-rate-limit');
const { runJob } = require('../controllers/digestController');

const router = express.Router();

// Rotas chamadas por agendadores (GitHub Actions), protegidas por CRON_SECRET
const jobLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas chamadas. Aguarde alguns minutos.' },
});
router.post('/weekly-digest', jobLimiter, runJob);

module.exports = router;
