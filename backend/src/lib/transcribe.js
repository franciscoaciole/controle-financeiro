// Fala gravada no celular -> texto, pelo Google Gemini.
//
// Por que existe: no iPhone, o reconhecimento de voz do Safari deixa o microfone
// aceso depois de usar e nem funciona no app instalado na tela de início.
// Então o app grava alguns segundos, solta o microfone e manda o áudio para cá.
//
// Regras:
// - O áudio só passa pela memória: não é salvo nem registrado em log.
// - Qualquer falha vira um código curto que o app transforma em aviso, e a pessoa
//   segue pelo teclado. A voz nunca trava o registro.

const DEFAULT_MODEL = 'gemini-flash-lite-latest';
const TIMEOUT_MS = 12000;
const MAX_CHARS = 300;

// Tipos que os celulares gravam -> nome que o Gemini aceita
const MIME_MAP = {
  'audio/mp4': 'audio/m4a', // iPhone (AAC em MP4)
  'audio/m4a': 'audio/m4a',
  'audio/x-m4a': 'audio/m4a',
  'audio/aac': 'audio/aac',
  'audio/webm': 'audio/webm', // Chrome e Android
  'audio/ogg': 'audio/ogg', // Firefox
  'audio/mpeg': 'audio/mpeg',
  'audio/wav': 'audio/wav',
};

// "audio/webm;codecs=opus" -> "audio/webm"; tipo desconhecido -> null
function geminiMime(contentType) {
  const base = String(contentType || '').split(';')[0].trim().toLowerCase();
  return MIME_MAP[base] || null;
}

const INSTRUCTION = [
  'Transcreva o áudio, que é uma pessoa no Brasil falando um gasto ou uma receita.',
  'Devolva só as palavras ditas, em português do Brasil, numa linha.',
  'Escreva valores em algarismos com vírgula nos centavos (ex.: 87,50).',
  'Sem comentários, aspas ou pontuação final. Se não houver fala, devolva vazio.',
].join(' ');

class TranscribeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// fetchImpl e env podem ser trocados nos testes
async function transcribeAudio(buffer, contentType, { fetchImpl = globalThis.fetch, env = process.env } = {}) {
  const mime = geminiMime(contentType);
  if (!mime) throw new TranscribeError('format');
  if (!buffer?.length) throw new TranscribeError('empty');

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || typeof fetchImpl !== 'function') throw new TranscribeError('unavailable');

  const model = env.GEMINI_VOICE_MODEL || env.GEMINI_MODEL || DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: INSTRUCTION }, { inlineData: { mimeType: mime, data: buffer.toString('base64') } }],
          },
        ],
        generationConfig: { temperature: 0, maxOutputTokens: 120 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    console.warn(`[voz] Falha ao chamar o Gemini (${error.name}).`);
    throw new TranscribeError(error.name === 'TimeoutError' ? 'timeout' : 'unavailable');
  }

  if (response.status === 429) throw new TranscribeError('quota'); // cota grátis acabou
  if (!response.ok) {
    console.warn(`[voz] Gemini respondeu ${response.status}.`);
    throw new TranscribeError('unavailable');
  }

  const data = await response.json();
  const text = (data?.candidates?.[0]?.content?.parts || [])
    .map((p) => p.text || '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'“”]+|["'“”.]+$/g, '')
    .trim()
    .slice(0, MAX_CHARS);
  return text;
}

module.exports = { transcribeAudio, geminiMime, TranscribeError };
