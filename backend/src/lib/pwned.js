const crypto = require('node:crypto');

// Confere se a senha já apareceu em vazamentos, pela API Pwned Passwords
// (Have I Been Pwned). Usa k-anonymity: só os 5 primeiros caracteres do
// SHA-1 saem do servidor; a senha e o hash inteiro nunca saem.
// Se a API falhar ou demorar, responde false: o cadastro nunca trava por isso.
const RANGE_URL = 'https://api.pwnedpasswords.com/range/';
const TIMEOUT_MS = 3000;

async function isPwnedPassword(password, { fetchImpl = globalThis.fetch, timeoutMs = TIMEOUT_MS } = {}) {
  if (typeof password !== 'string' || !password || typeof fetchImpl !== 'function') return false;

  const hash = crypto.createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase();
  const prefix = hash.slice(0, 5);
  const suffix = hash.slice(5);

  try {
    const response = await fetchImpl(RANGE_URL + prefix, {
      // Padding: a resposta tem sempre tamanho parecido, então nem o
      // tamanho dela revela qual prefixo foi pedido
      headers: { 'Add-Padding': 'true', 'User-Agent': 'finan-plus-backend' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return false;

    const body = await response.text();
    return body.split('\n').some((line) => {
      const [lineSuffix, count] = line.trim().split(':');
      // Linhas de padding vêm com contagem 0 e não contam como vazamento
      return lineSuffix === suffix && Number(count) > 0;
    });
  } catch {
    return false;
  }
}

const PWNED_MESSAGE = 'Essa senha já apareceu em vazamentos de dados. Escolha outra.';

module.exports = { isPwnedPassword, PWNED_MESSAGE };
