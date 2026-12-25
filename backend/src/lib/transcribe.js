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

// Marcas que o reconhecimento costuma escrever errado ("ifude", "uber eats")
const BRANDS = [
  'iFood', 'Uber', '99', 'Pix', 'Netflix', 'Spotify', 'Mercado Livre', 'Shopee', 'Amazon',
  "McDonald's", 'Burger King', 'Rappi', 'Zé Delivery', 'Smart Fit', 'Shein', 'Magalu', 'Nubank',
];

// O Gemini devolve os pedaços separados (e não só o texto cru): assim número por
// extenso, gíria e marca já chegam certos, e o app não precisa adivinhar.
function buildInstruction(categories = []) {
  const names = categories.map((c) => c.name).filter(Boolean).slice(0, 40);
  return [
    'Você ouve um áudio curto de uma pessoa registrando um gasto ou uma receita num app de finanças.',
    'Ela pode falar em português, inglês ou espanhol (o app tem os três idiomas).',
    'Responda no JSON pedido:',
    '"fala": o que a pessoa disse, como foi dito.',
    '"valor": o valor em reais como número (ex.: 25.9). Entenda número por extenso e gíria:',
    '"vinte e cinco" = 25; "25 conto", "25 pila", "25 paus", "25 mangos" = 25; "dois e cinquenta" = 2.5;',
    '"cinco e noventa" = 5.9; "real e meio" = 1.5; "dez e meio" = 10.5; "cinquentinha" = 50;',
    '"cento e vinte" = 120; "mil e duzentos" = 1200; "um e noventa e nove" = 1.99.',
    'Em inglês: "twenty five" = 25; "25 bucks" = 25; "two fifty" = 2.5; "a hundred and twenty" = 120.',
    'Em espanhol: "veinticinco" = 25; "treinta y cinco con noventa" = 35.9; "ciento veinte" = 120; "mil doscientos" = 1200.',
    'Se a pessoa não disse valor, null.',
    '"tipo": "receita" se ela recebeu dinheiro (recebi, ganhei, caiu, entrou, salário, freela pago;',
    'received, got paid, earned; recibí, cobré, me pagaron), senão "gasto".',
    '"descricao": o que foi comprado ou de onde veio o dinheiro, em poucas palavras e no idioma em que a pessoa falou,',
    'sem valor, sem data e sem verbos como gastei, paguei, comprei (spent, paid, bought; gasté, pagué, compré).',
    'Escreva marcas do jeito oficial: ' + BRANDS.join(', ') + '.',
    '"quando": "ontem" (yesterday, ayer), "anteontem" (day before yesterday, anteayer) ou vazio.',
    '"dia": o número se ela disse "dia 10" (on the 10th, el día 10), senão null.',
    names.length ? `Categorias que a pessoa usa (só para entender o contexto): ${names.join(', ')}.` : '',
    'Se não houver fala, devolva "fala" vazia e "valor" null.',
  ]
    .filter(Boolean)
    .join(' ');
}

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    fala: { type: 'STRING' },
    valor: { type: 'NUMBER', nullable: true },
    tipo: { type: 'STRING', enum: ['gasto', 'receita'] },
    descricao: { type: 'STRING' },
    quando: { type: 'STRING', enum: ['', 'ontem', 'anteontem'] },
    dia: { type: 'INTEGER', nullable: true },
  },
  required: ['fala', 'valor', 'tipo', 'descricao'],
};

function formatValue(value) {
  const cents = Math.round(value * 100);
  return cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2).replace('.', ',');
}

const clean = (text) => String(text || '').replace(/\s+/g, ' ').replace(/^["'“”]+|["'“”.]+$/g, '').trim();

// Pedaços do Gemini -> frase no formato que o app já entende ("recebi freela 300 reais ontem").
// Sem valor, volta só a descrição: o app preenche o resto e pede só o valor.
function buildPhrase(parsed) {
  if (!parsed || typeof parsed !== 'object') return '';
  const description = clean(parsed.descricao).slice(0, 100);
  const value = Number(parsed.valor);
  const hasValue = Number.isFinite(value) && value > 0 && value < 10_000_000;
  if (!description && !hasValue) return '';
  const parts = [];
  if (parsed.tipo === 'receita') parts.push('recebi');
  if (description) parts.push(description);
  if (hasValue) parts.push(`${formatValue(value)} reais`);
  if (parsed.quando === 'ontem' || parsed.quando === 'anteontem') parts.push(parsed.quando);
  else if (Number.isInteger(parsed.dia) && parsed.dia >= 1 && parsed.dia <= 31) parts.push(`dia ${parsed.dia}`);
  return parts.join(' ').slice(0, MAX_CHARS);
}

// A resposta deveria ser JSON; se vier texto solto, usa como frase mesmo
function phraseFromModel(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  try {
    const parsed = JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim());
    if (typeof parsed === 'string') return clean(parsed).slice(0, MAX_CHARS);
    return buildPhrase(parsed);
  } catch {
    return clean(text).slice(0, MAX_CHARS);
  }
}

class TranscribeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

// fetchImpl e env podem ser trocados nos testes
async function transcribeAudio(buffer, contentType, { fetchImpl = globalThis.fetch, env = process.env, categories = [] } = {}) {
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
            parts: [{ text: buildInstruction(categories) }, { inlineData: { mimeType: mime, data: buffer.toString('base64') } }],
          },
        ],
        generationConfig: {
          temperature: 0,
          maxOutputTokens: 300,
          responseMimeType: 'application/json',
          responseSchema: RESPONSE_SCHEMA,
        },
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
  const raw = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  return phraseFromModel(raw);
}

module.exports = { transcribeAudio, geminiMime, buildPhrase, phraseFromModel, buildInstruction, TranscribeError };
