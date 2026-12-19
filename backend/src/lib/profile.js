// Regras do perfil personalizado: apelido, dia do pagamento, foto e metas.
// Funções puras (sem banco), testadas em test/profile.test.js.
const shared = require('../../../shared/contracts.mjs');

const { MAX_AMOUNT } = shared;

const PAY_MODES = ['MONTH', 'FIXED', 'TWICE', 'BUSINESS'];
const MAX_NICKNAME = 20;
const MAX_GOAL_NAME = 40;
const MAX_BUSINESS_DAY = 10;
const MAX_GOALS_PER_USER = 1; // uma meta por vez, por enquanto
const MAX_DEPOSITS_PER_USER = 5000;
const MAX_AVATAR_BYTES = 80 * 1024;

// Listas fechadas: o app desenha o ícone e a cor a partir da chave
const GOAL_ICONS = ['viagem', 'reserva', 'celular', 'carro', 'casa', 'estudos', 'presente', 'outra'];
const GOAL_COLORS = ['lime', 'pos', 'warn', 'accent'];

// Letras (com acento), números, espaço e . ' -. Nada de < > ou controle.
const NAME_RE = /^[\p{L}\p{N} .'-]+$/u;

function cleanText(value) {
  if (typeof value !== 'string') return null;
  return value.normalize('NFC').replace(/\s+/g, ' ').trim();
}

function parseNickname(value) {
  if (value === null) return { value: null };
  const text = cleanText(value);
  if (text === null) return { error: 'Apelido inválido.' };
  if (text === '') return { value: null };
  if (text.length > MAX_NICKNAME) return { error: `O apelido pode ter até ${MAX_NICKNAME} letras.` };
  if (!NAME_RE.test(text)) return { error: 'Use só letras, números e espaço no apelido.' };
  return { value: text };
}

const isDay = (d) => Number.isInteger(d) && d >= 1 && d <= 31;

// Devolve as colunas do banco já prontas (dias limpos quando não se aplicam)
function parsePay(pay) {
  if (!pay || typeof pay !== 'object') return { error: 'Forma de pagamento inválida.' };
  const { mode } = pay;
  if (!PAY_MODES.includes(mode)) return { error: 'Escolha como você recebe.' };
  const shift = pay.shiftWeekend === undefined ? true : pay.shiftWeekend;
  if (typeof shift !== 'boolean') return { error: 'Forma de pagamento inválida.' };

  if (mode === 'MONTH') {
    return { value: { payMode: 'MONTH', payDay1: null, payDay2: null, payShiftWeekend: true } };
  }
  if (mode === 'FIXED') {
    if (!isDay(pay.day1)) return { error: 'Escolha o dia em que o pagamento cai.' };
    return { value: { payMode: mode, payDay1: pay.day1, payDay2: null, payShiftWeekend: shift } };
  }
  if (mode === 'TWICE') {
    if (!isDay(pay.day1) || !isDay(pay.day2)) return { error: 'Escolha os dois dias do pagamento.' };
    if (pay.day1 === pay.day2) return { error: 'Os dois dias precisam ser diferentes.' };
    return { value: { payMode: mode, payDay1: pay.day1, payDay2: pay.day2, payShiftWeekend: shift } };
  }
  // BUSINESS: N-ésimo dia útil (já cai em dia útil, não precisa ajustar)
  if (!Number.isInteger(pay.day1) || pay.day1 < 1 || pay.day1 > MAX_BUSINESS_DAY) {
    return { error: `Escolha um dia útil entre 1 e ${MAX_BUSINESS_DAY}.` };
  }
  return { value: { payMode: mode, payDay1: pay.day1, payDay2: null, payShiftWeekend: true } };
}

// PUT /account/profile { nickname?, pay? }: só mexe no que veio
function parseProfile(body) {
  const input = body && typeof body === 'object' ? body : {};
  const data = {};
  if ('nickname' in input) {
    const r = parseNickname(input.nickname);
    if (r.error) return { error: r.error };
    data.nickname = r.value;
  }
  if ('pay' in input) {
    const r = parsePay(input.pay);
    if (r.error) return { error: r.error };
    Object.assign(data, r.value);
  }
  if (Object.keys(data).length === 0) return { error: 'Nada para salvar.' };
  return { data };
}

function profileView(user) {
  return {
    name: user.name,
    nickname: user.nickname ?? null,
    pay: {
      mode: user.payMode,
      day1: user.payDay1 ?? null,
      day2: user.payDay2 ?? null,
      shiftWeekend: user.payShiftWeekend,
    },
    avatarUpdatedAt: user.avatar ? user.avatar.updatedAt : null,
  };
}

// A foto tem que ser o que diz ser: confere os primeiros bytes do arquivo
function avatarProblem(buffer, mime) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return 'Foto inválida.';
  if (buffer.length > MAX_AVATAR_BYTES) return 'Foto grande demais.';
  const isWebp = buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP';
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/webp' && isWebp) return null;
  if (mime === 'image/jpeg' && isJpeg) return null;
  return 'Foto inválida.';
}

function parseGoal(body, partial = false) {
  const input = body && typeof body === 'object' ? body : {};
  const data = {};

  if (!partial || 'name' in input) {
    const name = cleanText(input.name);
    if (!name) return { error: 'Dê um nome pra meta.' };
    if (name.length > MAX_GOAL_NAME) return { error: `O nome pode ter até ${MAX_GOAL_NAME} letras.` };
    if (!NAME_RE.test(name)) return { error: 'Use só letras, números e espaço no nome.' };
    data.name = name;
  }
  if (!partial || 'icon' in input) {
    if (!GOAL_ICONS.includes(input.icon)) return { error: 'Escolha um ícone da lista.' };
    data.icon = input.icon;
  }
  if (!partial || 'color' in input) {
    if (!GOAL_COLORS.includes(input.color)) return { error: 'Escolha uma cor da lista.' };
    data.color = input.color;
  }
  if (!partial || 'target' in input) {
    const target = shared.toAmount(input.target);
    if (target === null || target <= 0) return { error: 'Escolha quanto quer juntar.' };
    data.target = target;
  }
  if ('deadline' in input) {
    if (input.deadline === null) data.deadline = null;
    else {
      const d = shared.toDate(input.deadline);
      if (!d) return { error: 'Prazo inválido.' };
      data.deadline = d;
    }
  }
  if (partial && Object.keys(data).length === 0) return { error: 'Nada para salvar.' };
  return { data };
}

// Guardar (positivo) ou tirar (negativo) da meta
function parseDeposit(body, today) {
  const input = body && typeof body === 'object' ? body : {};
  // Como nas outras rotas: número de verdade, ou texto só com dígitos e ponto.
  // Number() aceitaria "1e3", "0x10" e true.
  let raw = null;
  if (typeof input.amount === 'number') raw = input.amount;
  else if (typeof input.amount === 'string' && /^-?\d+(\.\d+)?$/.test(input.amount.trim())) {
    raw = Number(input.amount.trim());
  }
  if (raw === null || !Number.isFinite(raw) || raw === 0) return { error: 'Escolha um valor.' };
  const amount = Math.round(raw * 100) / 100;
  if (amount === 0 || Math.abs(amount) > MAX_AMOUNT) return { error: 'Valor inválido.' };
  const date = input.date === undefined ? today : shared.toDate(input.date);
  if (!date) return { error: 'Data inválida.' };
  return { data: { amount, date } };
}

module.exports = {
  PAY_MODES,
  GOAL_ICONS,
  GOAL_COLORS,
  MAX_GOALS_PER_USER,
  MAX_DEPOSITS_PER_USER,
  MAX_AVATAR_BYTES,
  parseProfile,
  profileView,
  avatarProblem,
  parseGoal,
  parseDeposit,
};
