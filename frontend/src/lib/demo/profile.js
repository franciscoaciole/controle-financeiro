// Perfil e metas no modo demo: mesmas rotas e formatos do servidor
// (backend/src/controllers/profileController.js e goalController.js),
// guardados só nesta aba. Foto não existe na demo: fica nas iniciais.

import { t } from '../../i18n/idioma.js';

const GOAL_ICONS = ['viagem', 'reserva', 'celular', 'carro', 'casa', 'estudos', 'presente', 'outra'];
const GOAL_COLORS = ['lime', 'pos', 'warn', 'accent'];
const round2 = (n) => Math.round(n * 100) / 100;
const dayKey = (d) => d.toISOString().slice(0, 10);

// A pessoa da demo recebe todo dia 5, como o salário dos dados de exemplo
export const DEMO_PROFILE = Object.freeze({
  nickname: null,
  pay: { mode: 'FIXED', day1: 5, day2: null, shiftWeekend: true },
});

function seedGoals(now) {
  const back = (days) => dayKey(new Date(now.getTime() - days * 86400000));
  return [
    {
      id: 'meta-demo',
      name: t('Viagem'),
      icon: 'viagem',
      color: 'lime',
      target: 3000,
      deadline: null,
      createdAt: new Date(now.getTime() - 60 * 86400000).toISOString(),
      deposits: [
        { id: 'g1', amount: 400, date: back(40) },
        { id: 'g2', amount: 200, date: back(12) },
        { id: 'g3', amount: 40, date: back(1) },
      ],
    },
  ];
}

const profileOf = (db) => db.profile || DEMO_PROFILE;
const goalsOf = (db, now) => db.goals || seedGoals(now);

function profileView(db) {
  const p = profileOf(db);
  return { name: t('Visitante'), nickname: p.nickname, pay: { ...p.pay }, avatarUpdatedAt: null };
}

function goalView(goal, from) {
  const sorted = [...goal.deposits].sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  const saved = goal.deposits.reduce((s, d) => s + d.amount, 0);
  const since = from ? goal.deposits.filter((d) => d.date >= from).reduce((s, d) => s + d.amount, 0) : 0;
  const rest = { ...goal };
  delete rest.deposits;
  return { ...rest, saved: round2(saved), savedSince: round2(since), deposits: sorted.slice(0, 5) };
}

function parsePay(pay) {
  if (!pay || typeof pay !== 'object') return null;
  const isDay = (d) => Number.isInteger(d) && d >= 1 && d <= 31;
  const shift = pay.shiftWeekend !== false;
  if (pay.mode === 'MONTH') return { mode: 'MONTH', day1: null, day2: null, shiftWeekend: true };
  if (pay.mode === 'FIXED' && isDay(pay.day1)) return { mode: 'FIXED', day1: pay.day1, day2: null, shiftWeekend: shift };
  if (pay.mode === 'TWICE' && isDay(pay.day1) && isDay(pay.day2) && pay.day1 !== pay.day2) {
    return { mode: 'TWICE', day1: pay.day1, day2: pay.day2, shiftWeekend: shift };
  }
  if (pay.mode === 'BUSINESS' && Number.isInteger(pay.day1) && pay.day1 >= 1 && pay.day1 <= 10) {
    return { mode: 'BUSINESS', day1: pay.day1, day2: null, shiftWeekend: true };
  }
  return null;
}

function parseGoal(body, partial) {
  const data = {};
  if (!partial || 'name' in body) {
    const name = typeof body.name === 'string' ? body.name.replace(/\s+/g, ' ').trim() : '';
    if (!name || name.length > 40) return { error: t('Dê um nome pra meta.') };
    data.name = name;
  }
  if (!partial || 'icon' in body) {
    if (!GOAL_ICONS.includes(body.icon)) return { error: t('Escolha um ícone da lista.') };
    data.icon = body.icon;
  }
  if (!partial || 'color' in body) {
    if (!GOAL_COLORS.includes(body.color)) return { error: t('Escolha uma cor da lista.') };
    data.color = body.color;
  }
  if (!partial || 'target' in body) {
    const target = Number(body.target);
    if (!Number.isFinite(target) || target <= 0) return { error: t('Escolha quanto quer juntar.') };
    data.target = round2(target);
  }
  if ('deadline' in body) data.deadline = body.deadline ? String(body.deadline).slice(0, 10) : null;
  return { data };
}

// Devolve { status, data, db } ou null quando a rota não é daqui
export function handleProfileRequest(db, { method, path, body, params }, now) {
  const reply = (status, data, next = db) => ({ status, data, db: next });
  const fail = (status, error) => reply(status, { error });

  if (path === '/account/profile' && method === 'GET') return reply(200, profileView(db));
  if (path === '/account/profile' && method === 'PUT') {
    const next = { ...profileOf(db), pay: { ...profileOf(db).pay } };
    if ('nickname' in body) {
      const nick = typeof body.nickname === 'string' ? body.nickname.replace(/\s+/g, ' ').trim() : null;
      if (nick && nick.length > 20) return fail(400, t('O apelido pode ter até 20 letras.'));
      next.nickname = nick || null;
    }
    if ('pay' in body) {
      const pay = parsePay(body.pay);
      if (!pay) return fail(400, t('Escolha como você recebe.'));
      next.pay = pay;
    }
    const db2 = { ...db, profile: next };
    return reply(200, profileView(db2), db2);
  }
  if (path === '/account/avatar') {
    if (method === 'GET') return fail(404, t('Sem foto.'));
    if (method === 'DELETE') return reply(204, null);
    return fail(400, t('Na demonstração a foto fica nas iniciais. Crie sua conta pra pôr a sua.'));
  }

  if (!path.startsWith('/goals')) return null;
  const goals = goalsOf(db, now);
  const save = (list) => ({ ...db, goals: list });

  if (path === '/goals' && method === 'GET') {
    return reply(200, goals.map((g) => goalView(g, params?.from)));
  }
  if (path === '/goals' && method === 'POST') {
    if (goals.length >= 1) return fail(409, t('Por enquanto é uma meta de cada vez. Termine ou apague a atual.'));
    const parsed = parseGoal(body, false);
    if (parsed.error) return fail(400, parsed.error);
    const goal = { id: `meta-${now.getTime()}`, deadline: null, createdAt: now.toISOString(), deposits: [], ...parsed.data };
    return reply(201, goalView(goal), save([...goals, goal]));
  }

  const m = path.match(/^\/goals\/([^/]+)(?:\/deposits(?:\/([^/]+))?)?$/);
  if (!m) return fail(404, t('Rota não disponível na demonstração.'));
  const goal = goals.find((g) => g.id === m[1]);
  if (!goal) return fail(404, t('Meta não encontrada.'));
  const isDeposits = path.includes('/deposits');

  if (!isDeposits && method === 'PUT') {
    const parsed = parseGoal(body, true);
    if (parsed.error) return fail(400, parsed.error);
    const updated = { ...goal, ...parsed.data };
    return reply(200, goalView(updated), save(goals.map((g) => (g.id === goal.id ? updated : g))));
  }
  if (!isDeposits && method === 'DELETE') return reply(204, null, save(goals.filter((g) => g.id !== goal.id)));

  if (isDeposits && !m[2] && method === 'POST') {
    const amount = round2(Number(body.amount));
    if (!Number.isFinite(amount) || amount === 0) return fail(400, t('Escolha um valor.'));
    const saved = goal.deposits.reduce((s, d) => s + d.amount, 0);
    if (round2(saved + amount) < 0) return fail(400, t('Não dá pra tirar mais do que tem guardado.'));
    const dep = { id: `d-${now.getTime()}-${goal.deposits.length}`, amount, date: body.date || dayKey(now) };
    const updated = { ...goal, deposits: [...goal.deposits, dep] };
    return reply(201, { ...dep, saved: round2(saved + amount) }, save(goals.map((g) => (g.id === goal.id ? updated : g))));
  }
  if (isDeposits && m[2] && method === 'DELETE') {
    const dep = goal.deposits.find((d) => d.id === m[2]);
    if (!dep) return fail(404, t('Registro não encontrado.'));
    // Igual ao servidor: desfazer um guardar que já foi tirado deixaria a meta negativa
    const saved = goal.deposits.reduce((s, d) => s + d.amount, 0);
    if (round2(saved - dep.amount) < 0) return fail(409, t('Esse valor já foi tirado da meta, então não dá pra desfazer.'));
    const updated = { ...goal, deposits: goal.deposits.filter((d) => d.id !== m[2]) };
    return reply(204, null, save(goals.map((g) => (g.id === goal.id ? updated : g))));
  }
  return fail(404, t('Rota não disponível na demonstração.'));
}
