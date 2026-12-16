const express = require('express');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const {
  register,
  login,
  passwordResetStatus,
  forgotPassword,
  resetPassword,
} = require('../controllers/authController');

const router = express.Router();

// Login: 10 tentativas ERRADAS por IP a cada 15 minutos.
// Logins bem-sucedidos não contam.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas de login. Aguarde 15 minutos e tente de novo.' },
});

// Login por conta: 10 tentativas ERRADAS no mesmo e-mail a cada 15 minutos,
// venham de quantos IPs vierem. O limite por IP sozinho não segura quem
// testa senhas de uma conta trocando de IP (botnet, VPN, 4G).
// Troca consciente: alguém pode travar o login de outra pessoa por 15 min
// errando de propósito; é o preço de impedir a adivinhação da senha.
function emailKey(req) {
  const email = req.body && req.body.email;
  if (typeof email === 'string' && email.trim()) {
    return `email:${email.trim().toLowerCase().slice(0, 254)}`;
  }
  return `ip:${ipKeyGenerator(req.ip)}`;
}

const loginByEmailLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: emailKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas nesta conta. Aguarde 15 minutos e tente de novo.' },
});

// Cadastro: 10 contas por IP a cada hora.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitos cadastros a partir desta rede. Tente novamente mais tarde.' },
});

// Esqueci a senha: 5 pedidos por IP e 3 por e-mail a cada hora. Segura quem
// tenta lotar a caixa de alguém e o limite diário do provedor de e-mail.
const forgotLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitos pedidos de senha nova. Aguarde uma hora e tente de novo.' },
});
const forgotByEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  keyGenerator: emailKey,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitos pedidos de senha nova. Aguarde uma hora e tente de novo.' },
});
// Criar a senha nova: 10 tentativas por IP a cada 15 minutos
const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.' },
});

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, loginByEmailLimiter, login);
router.get('/password-reset', passwordResetStatus);
router.post('/forgot-password', forgotLimiter, forgotByEmailLimiter, forgotPassword);
router.post('/reset-password', resetLimiter, resetPassword);

module.exports = router;
