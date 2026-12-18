const prisma = require('../lib/prisma');
const { transcribeAudio, TranscribeError } = require('../lib/transcribe');

const MESSAGES = {
  format: 'Formato de áudio não suportado.',
  empty: 'Não chegou áudio.',
  quota: 'A voz grátis acabou por agora. Use o teclado e tente mais tarde.',
  timeout: 'Demorou demais para entender. Tente de novo ou use o teclado.',
  unavailable: 'A voz está indisponível agora. Use o teclado.',
};

const STATUS = { format: 415, empty: 400, quota: 503, timeout: 504, unavailable: 503 };

// POST /voice/transcribe  (corpo: o áudio cru, Content-Type audio/...)
async function transcribe(req, res) {
  try {
    // Só os nomes das categorias vão de contexto (nada de descrições ou valores)
    const categories = await prisma.category
      .findMany({ where: { userId: req.userId }, select: { name: true } })
      .catch(() => []);
    const text = await transcribeAudio(req.body, req.headers['content-type'], { categories });
    return res.json({ text });
  } catch (error) {
    if (error instanceof TranscribeError) {
      return res.status(STATUS[error.code] || 503).json({ error: MESSAGES[error.code], code: error.code });
    }
    console.error('[voz]', error.name);
    return res.status(500).json({ error: MESSAGES.unavailable, code: 'unavailable' });
  }
}

module.exports = { transcribe, MESSAGES };
