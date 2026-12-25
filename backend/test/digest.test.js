const test = require('node:test');
const assert = require('node:assert/strict');
const { buildDigest, escapeHtml } = require('../src/lib/digest');
const { sendEmail, maskEmail } = require('../src/lib/mailer');

const base = {
  name: 'Ana Souza',
  weekStart: '2026-12-07',
  weekEnd: '2026-12-13',
  week: {
    expense: 640.5,
    income: 0,
    count: 9,
    previousExpense: 800,
    topCategories: [
      { name: 'Alimentação', amount: 400 },
      { name: 'Transporte', amount: 140.5 },
      { name: 'Lazer', amount: 100 },
      { name: 'Saúde', amount: 0.5 },
    ],
  },
  budget: {
    items: [
      { categoryName: 'Lazer', limit: 200, spent: 230, remaining: -30, percent: 115, status: 'over' },
      { categoryName: 'Alimentação', limit: 1000, spent: 850, remaining: 150, percent: 85, status: 'warning' },
      { categoryName: 'Transporte', limit: 500, spent: 100, remaining: 400, percent: 20, status: 'ok' },
    ],
    totals: { remaining: 520 },
  },
  bills: {
    items: [
      { description: 'Aluguel', amount: 1200, active: true, status: 'due_soon', dueDate: '2026-12-15', daysUntil: 1 },
      { description: 'Netflix', amount: 44.9, active: true, status: 'upcoming', dueDate: '2026-12-28', daysUntil: 14 },
    ],
  },
  appUrl: 'https://app.test/dashboard',
  unsubscribeUrl: 'https://app.test/digest/unsubscribe?token=abc',
};

const plain = (s) => s.replace(/ /g, ' ');

test('resumo semanal: assunto conta as contas que vencem e compara com a semana anterior', () => {
  const digest = buildDigest(base);
  assert.equal(plain(digest.subject), 'Sua semana no Finan+: R$ 640,50 em gastos e 1 conta para pagar');
  const text = plain(digest.text);
  assert.match(text, /^Oi, Ana\./);
  assert.match(text, /Últimos 7 dias \(07\/12 a 13\/12\)/);
  assert.match(text, /R\$ 159,50 a menos que na semana anterior/);
  assert.match(text, /Lazer: passou R\$ 30,00 do limite/);
  assert.match(text, /Alimentação: faltam R\$ 150,00 \(85% usado\)/);
  assert.doesNotMatch(text, /Transporte: faltam/); // categoria folgada não entra
  assert.match(text, /Aluguel, R\$ 1\.200,00, vence terça \(15\/12\)/);
  assert.doesNotMatch(text, /Netflix/);
  assert.doesNotMatch(text, /Saúde: R\$/); // só as 3 maiores categorias
  assert.match(text, /Parar de receber: https:\/\/app\.test\/digest\/unsubscribe\?token=abc/);
});

test('resumo semanal: seções somem quando não há orçamento nem contas', () => {
  const digest = buildDigest({ ...base, week: { ...base.week, count: 0, expense: 0 }, budget: { items: [] }, bills: { items: [] } });
  assert.equal(digest.sections.length, 1);
  assert.match(digest.text, /Nenhum lançamento nos últimos 7 dias/);
  assert.doesNotMatch(digest.subject, /conta/);
});

test('resumo semanal: nomes vindos do usuário são escapados no HTML', () => {
  const digest = buildDigest({
    ...base,
    bills: { items: [{ ...base.bills.items[0], description: '<img src=x onerror=alert(1)>' }] },
  });
  assert.doesNotMatch(digest.html, /<img/);
  assert.match(digest.html, /&lt;img src=x/);
  assert.equal(escapeHtml(`"a" & 'b'`), '&quot;a&quot; &amp; &#39;b&#39;');
});

test('resumo semanal: categorias padrão saem no idioma; as criadas pela pessoa ficam como estão', () => {
  const data = { ...base, week: { ...base.week, topCategories: [{ name: 'Pet', amount: 500 }, ...base.week.topCategories] } };
  const es = plain(buildDigest({ ...data, lang: 'es' }).text);
  assert.match(es, /Comida: R\$ 400,00/);
  assert.match(es, /Ocio: pasó R\$ 30,00 del límite/);
  assert.doesNotMatch(es, /Alimentação|Lazer/);
  const en = plain(buildDigest({ ...data, lang: 'en' }).text);
  assert.match(en, /Food: R\$400\.00/);
  assert.match(en, /Transportation/);
  const pt = plain(buildDigest(data).text);
  assert.match(pt, /Alimentação: R\$ 400,00/);
  assert.match(pt, /Pet: R\$ 500,00/);
});

test('mailer: sem RESEND_API_KEY o envio é simulado e não chama a rede', async () => {
  let called = false;
  const original = console.log;
  console.log = () => {};
  const result = await sendEmail(
    { to: 'ana@exemplo.com', subject: 'Oi', html: '<p>oi</p>', text: 'oi' },
    { env: {}, fetchImpl: async () => { called = true; } },
  );
  console.log = original;
  assert.equal(result.dryRun, true);
  assert.equal(called, false);
  assert.equal(maskEmail('francisco@gmail.com'), 'fr***@gmail.com');
});

test('mailer: com chave, manda para o Resend e trata erro do provedor', async () => {
  let request = null;
  const ok = await sendEmail(
    { to: 'ana@exemplo.com', subject: 'Oi', html: '<p>oi</p>', text: 'oi' },
    {
      env: { RESEND_API_KEY: 'k', DIGEST_FROM: 'Finan+ <r@x.com>' },
      fetchImpl: async (url, options) => {
        request = { url, options };
        return { ok: true, json: async () => ({ id: 'email-1' }) };
      },
    },
  );
  assert.equal(ok.id, 'email-1');
  assert.equal(request.url, 'https://api.resend.com/emails');
  assert.equal(request.options.headers.Authorization, 'Bearer k');
  assert.deepEqual(JSON.parse(request.options.body).to, ['ana@exemplo.com']);

  await assert.rejects(
    sendEmail(
      { to: 'a@b.com', subject: 's', html: '', text: '' },
      { env: { RESEND_API_KEY: 'k' }, fetchImpl: async () => ({ ok: false, status: 422 }) },
    ),
    /respondeu 422/,
  );
});
