const express = require('express');
const cors = require('cors');
const { RENEW_HEADER } = require('./lib/session');
const helmet = require('helmet');
const compression = require('compression');
const { rateLimit } = require('express-rate-limit');
const authRoutes = require('./routes/authRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const transactionRoutes = require('./routes/transactionRoutes');
const insightRoutes = require('./routes/insightRoutes');
const budgetRoutes = require('./routes/budgetRoutes');
const billRoutes = require('./routes/billRoutes');
const digestRoutes = require('./routes/digestRoutes');
const jobRoutes = require('./routes/jobRoutes');
const accountRoutes = require('./routes/accountRoutes');
const premiumRoutes = require('./routes/premiumRoutes');
const adminRoutes = require('./routes/adminRoutes');
const voiceRoutes = require('./routes/voiceRoutes');
const goalRoutes = require('./routes/goalRoutes');
const prisma = require('./lib/prisma');
const { checkDatabase } = require('./lib/health');

// Monta o app sem abrir a porta: o server.js liga o servidor e os testes de
// integração sobem o mesmo app numa porta qualquer, contra um Postgres de verdade.
const app = express();

// O Render fica na frente do servidor (proxy): sem isso, todo mundo
// pareceria ter o mesmo IP e o limite de tentativas valeria pra todos juntos
app.set('trust proxy', 1);

// Cabeçalhos de segurança. A política "cross-origin" é necessária porque
// o frontend (Firebase) e a API (Render) ficam em domínios diferentes
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

const allowedOrigins = [
  // Firebase Hosting (os dois endereços que o Firebase dá ao site)
  'https://meufinanmais.web.app',
  'https://meufinanmais.firebaseapp.com',
];
// Prévias do Firebase (meufinanmais--<canal>-<código>.web.app): só quem tem
// acesso ao projeto meufinanmais consegue criar um canal com esse nome
const PREVIEW_ORIGIN = /^https:\/\/meufinanmais--[a-z0-9-]+\.web\.app$/;
// Em desenvolvimento, o endereço local vem do .env (LOCAL_ORIGIN)
if (process.env.LOCAL_ORIGIN) allowedOrigins.push(process.env.LOCAL_ORIGIN);

app.use(cors({
  origin: function (origin, callback) {
    // permite requisições sem "origin" (ex: Postman, curl) e as da lista
    callback(null, !origin || allowedOrigins.includes(origin) || PREVIEW_ORIGIN.test(origin));
  },
  // O app lê o token renovado neste cabeçalho (ver lib/session.js)
  exposedHeaders: [RENEW_HEADER],
}));

// Respostas compactadas (gzip): a lista com anos de lançamentos cai ~10x no
// celular. Rotas que devolvem senha nova, token ou chave ficam de fora, para o
// tamanho da resposta nunca dar pista de um segredo (ataque BREACH).
app.use(
  compression({
    filter: (req, res) =>
      !req.path.startsWith('/auth') && !req.path.startsWith('/account') && compression.filter(req, res),
  })
);

// A importação de extrato é a única rota com corpo maior (até 500 lançamentos).
// Fica ANTES do parser geral, com limite de tentativas próprio e teto de 150 KB.
const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas importações. Aguarde alguns minutos.' },
});
app.use('/transactions/import', importLimiter, express.json({ limit: '150kb' }));

// Corpo das demais requisições limitado a 10 KB: o app nunca precisa de mais
app.use(express.json({ limit: '10kb' }));

// Limite geral das rotas de dados: 300 requisições por IP a cada 15 minutos
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas requisições. Aguarde alguns minutos.' },
});

// Dados da conta nunca ficam guardados no navegador (nem no disco do aparelho).
// Com ETag, o navegador revalidava (304) e devolvia junto um X-Session-Token
// antigo guardado: depois de trocar a senha, o app voltava ao token velho e saía.
app.set('etag', false);
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// Rotas
app.use('/auth', authRoutes);
app.use('/categories', apiLimiter, categoryRoutes);
app.use('/transactions', apiLimiter, transactionRoutes);
app.use('/insights', apiLimiter, insightRoutes);
app.use('/budgets', apiLimiter, budgetRoutes);
app.use('/bills', apiLimiter, billRoutes);
app.use('/digest', apiLimiter, digestRoutes);
app.use('/jobs', jobRoutes);
app.use('/account', apiLimiter, accountRoutes);
app.use('/premium', apiLimiter, premiumRoutes);
app.use('/admin', apiLimiter, adminRoutes);
app.use('/voice', apiLimiter, voiceRoutes);
app.use('/goals', apiLimiter, goalRoutes);

// Rota leve só para manter o servidor acordado (não toca no banco)
app.get('/ping', (req, res) => {
  res.send('pong');
});

// Saúde de verdade: servidor e banco. Usado pelo vigia (GitHub Actions) uma vez
// por hora; o limite evita que alguém fique acordando o banco à toa.
const healthLimiter = rateLimit({ windowMs: 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
app.get('/health', healthLimiter, async (req, res) => {
  const result = await checkDatabase(prisma, 8000);
  // versão = commit publicado (o Render preenche RENDER_GIT_COMMIT); o repositório é público
  const version = (process.env.RENDER_GIT_COMMIT || 'local').slice(0, 7);
  res.status(result.ok ? 200 : 503).json({ ...result, version });
});

// Erros de requisição (JSON quebrado ou grande demais) viram respostas claras
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Requisição grande demais.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON inválido.' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Erro interno do servidor.' });
});

module.exports = app;
