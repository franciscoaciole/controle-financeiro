// Base dos testes de integração: sobem o app de verdade numa porta livre,
// ligado a um Postgres de verdade (com as migrações aplicadas). Nada de
// Prisma falso aqui: o que estes testes pegam são as consultas, as travas
// do banco (únicos, cascatas) e o formato real das respostas.
//
// Segurança: estes testes APAGAM todas as tabelas. Por isso só rodam com
// INTEGRATION_DATABASE_URL apontando para um banco local (localhost).
// Nunca para o Neon de produção.
const INTEGRATION_URL = process.env.INTEGRATION_DATABASE_URL || '';
const isLocal = /@(localhost|127\.0\.0\.1)(:\d+)?\//.test(INTEGRATION_URL);

if (!INTEGRATION_URL) {
  throw new Error('Defina INTEGRATION_DATABASE_URL (Postgres local) para rodar os testes de integração.');
}
if (!isLocal) {
  throw new Error('INTEGRATION_DATABASE_URL precisa ser um banco local: estes testes apagam os dados.');
}

process.env.DATABASE_URL = INTEGRATION_URL;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-so-para-testes-de-integracao-0123456789';
process.env.APP_TIMEZONE = process.env.APP_TIMEZONE || 'America/Sao_Paulo';

// A checagem de senha vazada chama uma API externa. Nos testes ela responde
// "nenhum vazamento" sem sair para a internet: o teste não depende de rede.
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://api.pwnedpasswords.com/')) {
    return new Response('', { status: 200 });
  }
  return realFetch(url, options);
};

const prisma = require('../../src/lib/prisma');
const app = require('../../src/app');

let server;
let baseUrl;

async function start() {
  await new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', resolve);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
}

async function stop() {
  await new Promise((resolve) => server.close(resolve));
  await prisma.$disconnect();
}

// Zera o banco (a ordem não importa com CASCADE)
async function resetDatabase() {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "GoalDeposit", "Goal", "UserAvatar", "UsageDay", "PremiumWaitlist", "PasswordReset", "BillPayment", "Bill", "Budget", "DigestLog", "Transaction", "Category", "User" CASCADE'
  );
}

// Chamada HTTP de verdade ao app. Devolve { status, body }.
async function call(method, path, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await realFetch(baseUrl + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: response.status, body: parsed };
}

let counter = 0;

// Cria uma conta pela API e devolve o token de login.
async function signUp(name = 'Pessoa Teste') {
  counter += 1;
  const email = `pessoa${counter}-${Date.now()}@teste.dev`;
  const password = 'Senha-Forte-De-Teste-9137';
  const reg = await call('POST', '/auth/register', { body: { name, email, password } });
  if (reg.status !== 200) throw new Error(`Cadastro falhou: ${reg.status} ${JSON.stringify(reg.body)}`);
  const login = await call('POST', '/auth/login', { body: { email, password } });
  if (login.status !== 200) throw new Error(`Login falhou: ${login.status} ${JSON.stringify(login.body)}`);
  return { email, password, token: login.body.token, user: login.body.user };
}

async function categoryByName(token, name) {
  const { body } = await call('GET', '/categories', { token });
  return body.find((c) => c.name === name);
}

// Endereço do app de teste, para chamadas que não são JSON (ex.: áudio)
const address = () => baseUrl;

module.exports = { start, stop, resetDatabase, call, signUp, categoryByName, prisma, address };
