// Saúde do servidor: confere se o banco responde a tempo.
// Nunca devolve o erro em si (pode conter endereço ou usuário do banco).
async function checkDatabase(prisma, timeoutMs = 5000) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve({ ok: false }), timeoutMs);
  });
  const query = prisma
    .$queryRaw`SELECT 1 AS ok`
    .then(() => ({ ok: true }))
    .catch(() => ({ ok: false }));
  try {
    return await Promise.race([query, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { checkDatabase };
