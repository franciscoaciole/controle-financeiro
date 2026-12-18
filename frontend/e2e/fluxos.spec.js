import { test, expect } from '@playwright/test';
import { createHmac, randomBytes } from 'node:crypto';

// Fluxos principais do Finan+ de ponta a ponta, na ordem em que uma pessoa usaria.
// Rodam em série com a mesma conta (o cadastro tem limite por hora por IP).

const API = process.env.E2E_API_URL || 'http://localhost:3000';
const JWT_SECRET = process.env.E2E_JWT_SECRET || 'segredo-de-teste-e2e';

const stamp = Date.now().toString(36);
const account = {
  name: 'Teste E2E',
  email: `e2e-${stamp}-${randomBytes(3).toString('hex')}@teste.finan`,
  password: `Fn+${randomBytes(9).toString('base64url')}9a`,
  newPassword: `Nv+${randomBytes(9).toString('base64url')}7b`,
};

// Hoje no fuso do app (o mesmo do servidor no CI)
function today() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

function base64url(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

// Token como o servidor assina (HS256), mas emitido há 2 dias: deve ser renovado
function oldToken({ userId, tv }) {
  const issued = Math.floor(Date.now() / 1000) - 2 * 24 * 60 * 60;
  const head = base64url({ alg: 'HS256', typ: 'JWT' });
  const body = base64url({ userId, tv, st: issued, iat: issued, exp: issued + 30 * 24 * 60 * 60 });
  const sig = createHmac('sha256', JWT_SECRET).update(`${head}.${body}`).digest('base64url');
  return `${head}.${body}.${sig}`;
}

function payloadOf(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

async function apiLogin(request, password = account.password) {
  const res = await request.post(`${API}/auth/login`, { data: { email: account.email, password } });
  return res;
}

async function tokenOf(page) {
  return page.evaluate(() => localStorage.getItem('token'));
}

async function listTransactions(request, token) {
  const res = await request.get(`${API}/transactions`, { headers: { Authorization: `Bearer ${token}` } });
  expect(res.ok()).toBeTruthy();
  return res.json();
}

function receipt(value, to) {
  const [y, m, d] = today().split('-');
  return `Comprovante de Pix\nPix enviado\nValor\nR$ ${value}\nData\n${d}/${m}/${y}\nPara\n${to}`;
}

async function openQuickAdd(page) {
  await page.getByRole('button', { name: 'Registrar gasto ou receita' }).first().click();
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeVisible();
}

test.describe.configure({ mode: 'serial' });

test.describe('Fluxos principais', () => {
  /** @type {import('@playwright/test').Page} */
  let page;

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext();
    page = await context.newPage();
  });

  test.afterAll(async () => {
    await page.context().close();
  });

  test('cadastro leva direto para a conta', async () => {
    await page.goto('/register');
    await page.getByLabel('Nome').fill(account.name);
    await page.getByLabel('Email', { exact: true }).fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('login entra na conta', async () => {
    await page.evaluate(() => localStorage.clear());
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('login antigo é renovado sozinho ao abrir o app', async () => {
    const current = await tokenOf(page);
    const stale = oldToken(payloadOf(current));
    await page.evaluate((t) => localStorage.setItem('token', t), stale);
    const renewed = page.waitForResponse((r) => r.url().startsWith(API) && Boolean(r.headers()['x-session-token']));
    await page.reload();
    await renewed;
    await expect.poll(() => tokenOf(page)).not.toBe(stale);
    const fresh = payloadOf(await tokenOf(page));
    expect(fresh.iat).toBeGreaterThan(payloadOf(stale).iat);
    expect(fresh.st).toBe(payloadOf(stale).st); // o teto de 1 ano conta do primeiro login
  });

  test('registrar gasto pelos botões', async () => {
    await page.goto('/dashboard');
    await openQuickAdd(page);
    await page.getByRole('button', { name: '4', exact: true }).click();
    await page.getByRole('button', { name: '2', exact: true }).click();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Alimentação' }).click();
    await expect(page.getByText(/Gasto de R\$\s?42,00 salvo/)).toBeVisible();

    const list = await listTransactions(page.request, await tokenOf(page));
    expect(list.some((t) => Number(t.amount) === 42)).toBeTruthy();
  });

  test('registrar gasto pela voz', async () => {
    // Microfone de mentira: "ouve" a frase e termina, como o do navegador
    await page.addInitScript(() => {
      class FakeRecognition {
        start() {
          setTimeout(() => {
            const result = [{ transcript: 'gastei 25 reais no uber' }];
            result.isFinal = true;
            this.onresult?.({ results: [result] });
            this.onend?.();
          }, 150);
        }
        stop() { this.onend?.(); }
        abort() { this.onend?.(); }
      }
      window.SpeechRecognition = FakeRecognition;
      window.webkitSpeechRecognition = FakeRecognition;
    });
    await page.goto('/dashboard');
    await openQuickAdd(page);
    await page.getByRole('button', { name: 'Falar o valor' }).click();

    const save = page.getByRole('button', { name: 'Salvar gasto' });
    const transporte = page.getByRole('button', { name: 'Transporte' });
    await expect(save.or(transporte)).toBeVisible();
    if (await transporte.isVisible()) await transporte.click();
    await save.click();
    await expect(page.getByText(/Gasto de R\$\s?25,00 salvo/)).toBeVisible();
  });

  test('atalho com a chave salva direto, com Desfazer e Editar', async () => {
    const token = await tokenOf(page);
    const res = await page.request.get(`${API}/account/shortcut-key`, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.ok()).toBeTruthy();
    const { key } = await res.json();
    const text = receipt('38,50', 'Padaria Pao Quente');
    const before = (await listTransactions(page.request, token)).length;

    // Desfazer apaga o que foi salvo sozinho
    await page.goto(`/registrar#chave=${key}&texto=${encodeURIComponent(text)}`);
    await expect(page.getByText(/38,50 salvo em/)).toBeVisible();
    await expect.poll(async () => (await listTransactions(page.request, token)).length).toBe(before + 1);
    await page.getByRole('button', { name: 'Desfazer' }).click();
    await expect.poll(async () => (await listTransactions(page.request, token)).length).toBe(before);

    // Editar leva para a edição do lançamento salvo
    await page.goto(`/registrar#chave=${key}&texto=${encodeURIComponent(text)}`);
    await expect(page.getByText(/38,50 salvo em/)).toBeVisible();
    await page.getByRole('button', { name: 'Editar' }).click();
    await expect(page).toHaveURL(/\/transactions/);
    await expect(page.getByRole('dialog')).toBeVisible();
    expect((await listTransactions(page.request, token)).length).toBe(before + 1);
  });

  test('editar lançamento sem digitar: teclado do app, grade e sugestões', async () => {
    const token = await tokenOf(page);
    const target = (await listTransactions(page.request, token)).find((t) => Number(t.amount) === 42);
    expect(target).toBeTruthy();

    await page.goto(`/transactions?month=${today().slice(0, 7)}&editar=${target.id}`);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // Nenhum campo de digitação aberto na edição
    await expect(dialog.locator('input:not([type="date"]):not([type="file"])')).toHaveCount(0);

    await dialog.getByRole('button', { name: /^Valor/ }).click();
    await dialog.getByRole('button', { name: 'Apagar último número' }).click();
    await dialog.getByRole('button', { name: 'Apagar último número' }).click();
    await dialog.getByRole('button', { name: '5', exact: true }).click();
    await dialog.getByRole('button', { name: '0', exact: true }).click();
    await dialog.getByRole('button', { name: 'OK', exact: true }).click();

    await dialog.getByRole('button', { name: /^Categoria/ }).click();
    await dialog.getByRole('radio', { name: 'Transporte' }).click();
    await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(page.getByText('Transação atualizada.')).toBeVisible();

    const saved = (await listTransactions(page.request, token)).find((t) => t.id === target.id);
    expect(Number(saved.amount)).toBe(50);
    expect(saved.category?.name).toBe('Transporte');
  });

  test('categoria, limite e conta fixa sem digitar', async () => {
    const token = await tokenOf(page);
    const auth = { headers: { Authorization: `Bearer ${token}` } };

    // Categoria: nome pronto num toque
    await page.goto('/categories');
    await page.getByRole('button', { name: 'Nova categoria' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Viagem' }).click();
    await dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
    await expect(dialog).toBeHidden();
    const categories = await (await page.request.get(`${API}/categories`, auth)).json();
    const viagem = categories.find((c) => c.name === 'Viagem');
    expect(viagem?.type).toBe('EXPENSE');

    // Limite: valor redondo num toque
    await page.goto('/month?aba=orcamento');
    await page.getByRole('button', { name: 'Definir limite de Viagem' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Usar R\$\s?300,00$/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Salvar limite' }).click();
    await expect(page.getByText('Limite salvo.')).toBeVisible();
    const report = await (await page.request.get(`${API}/budgets`, auth)).json();
    expect(Number(report.items.find((i) => i.categoryId === viagem.id)?.limit)).toBe(300);

    // Conta fixa: nome pronto, valor no teclado do app e dia na grade
    await page.goto('/month?aba=contas');
    await page.getByRole('button', { name: 'Nova conta' }).click();
    const bill = page.getByRole('dialog');
    await bill.getByRole('radio', { name: 'Internet' }).click();
    await bill.getByRole('button', { name: '9', exact: true }).click();
    await bill.getByRole('button', { name: '9', exact: true }).click();
    await bill.getByRole('button', { name: 'OK', exact: true }).click();
    await bill.getByRole('radio', { name: 'Dia 10' }).click();
    await bill.getByRole('button', { name: 'Salvar conta' }).click();
    await expect(bill).toBeHidden();
    const bills = await (await page.request.get(`${API}/bills`, auth)).json();
    const internet = (bills.items || bills).find((b) => b.description === 'Internet');
    expect(Number(internet?.amount)).toBe(99);
    expect(internet?.dueDay).toBe(10);
  });

  test('link sem a chave nunca salva sozinho: abre o cartão de conferir', async () => {
    const token = await tokenOf(page);
    const before = (await listTransactions(page.request, token)).length;
    const text = receipt('12,30', 'Padaria Central');

    await page.goto(`/registrar#texto=${encodeURIComponent(text)}`);
    await expect(page.getByText('Confira antes de salvar')).toBeVisible();
    await expect(page.getByText(/ponha sua chave no atalho/)).toBeVisible();
    await page.waitForTimeout(1000);
    expect((await listTransactions(page.request, token)).length).toBe(before);

    // Chave de outra pessoa (ou inventada) também não salva
    await page.goto(`/registrar#chave=${'x'.repeat(24)}&texto=${encodeURIComponent(text)}`);
    await expect(page.getByText('Confira antes de salvar')).toBeVisible();
    expect((await listTransactions(page.request, token)).length).toBe(before);
  });

  test('importar extrato OFX', async () => {
    const day = today().replaceAll('-', '');
    const ofx = `OFXHEADER:100
DATA:OFXSGML

<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><BANKTRANLIST>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${day}<TRNAMT>-19.90<FITID>e2e1<MEMO>IFOOD *Restaurante</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>${day}<TRNAMT>-31.40<FITID>e2e2<MEMO>UBER *TRIP</STMTTRN>
</BANKTRANLIST></STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;
    const token = await tokenOf(page);
    const before = (await listTransactions(page.request, token)).length;

    await page.goto('/more');
    await page.getByRole('link', { name: /Importar extrato do banco/ }).click();
    await expect(page).toHaveURL(/importar=1/);
    await page.locator('input[type="file"]').first().setInputFiles({
      name: 'extrato.ofx',
      mimeType: 'application/x-ofx',
      buffer: Buffer.from(ofx, 'utf8'),
    });
    const submit = page.getByRole('button', { name: /^Importar 2 lançamentos$/ });
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect.poll(async () => (await listTransactions(page.request, token)).length).toBe(before + 2);
  });

  test('exportar CSV traz os lançamentos, sem fórmula', async () => {
    await page.goto('/more');
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: /Exportar transações/ }).click();
    const file = await download;
    const path = await file.path();
    const { readFile } = await import('node:fs/promises');
    const csv = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
    expect(csv).toMatch(/UBER \*TRIP/);
    expect(csv).toMatch(/Padaria Pao Quente/);
    expect(csv.split(/\r?\n/).some((line) => /(^|[;,])=/.test(line))).toBeFalsy();
  });

  test('trocar senha', async () => {
    // DEPURAR
    page.on('response', async (r) => {
      const a = (r.request().headers().authorization || '').slice(-12);
      if (r.status() >= 400) console.log('DBG', r.status(), r.request().method(), r.url(), a, await r.text().catch(() => ''));
      if (r.url().includes('/account/password')) console.log('DBG pwd', r.status(), a, JSON.stringify(await r.json().catch(() => ({}))).slice(-30), r.headers()['x-session-token'] ? 'renova' : '');
      else if (r.headers()['x-session-token']) console.log('DBG renova', r.url(), a);
    });
    page.on('framenavigated', (f) => { if (f === page.mainFrame()) console.log('DBG nav', f.url()); });
    await page.goto('/more');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await page.getByLabel('Senha atual', { exact: true }).fill(account.password);
    await page.getByLabel('Nova senha', { exact: true }).fill(account.newPassword);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    // Espera o app guardar o token novo antes de recarregar (senão recarrega com o antigo)
    await expect(page.getByText(/Senha trocada/)).toBeVisible();
    console.log('DBG antes', page.url(), await page.evaluate(() => (localStorage.getItem('token') || '').slice(-12)));
    await expect.poll(async () => (await apiLogin(page.request, account.newPassword)).status()).toBe(200);
    expect((await apiLogin(page.request, account.password)).status()).toBe(401);
    // Continua logado neste aparelho (o token novo veio na resposta)
    console.log('DBG depois-poll', page.url(), await page.evaluate(() => (localStorage.getItem('token') || '').slice(-12)));
    await page.goto('/more');
    await page.waitForTimeout(1500);
    console.log('DBG fim', page.url(), await page.evaluate(() => [Boolean(localStorage.getItem('token')), Boolean(localStorage.getItem('user'))]));
    await expect(page.getByRole('button', { name: 'Excluir conta' })).toBeVisible();
  });

  test('perfil: apelido, dia do pagamento e meta sem digitar', async () => {
    const token = await tokenOf(page);
    const auth = { headers: { Authorization: `Bearer ${token}` } };

    // Apelido num toque (sugestão tirada do nome do cadastro)
    await page.goto('/more');
    await page.getByRole('link', { name: /Perfil/ }).click();
    await expect(page).toHaveURL(/\/perfil/);
    await page.getByRole('button', { name: /Como te chamar/ }).click();
    await page.getByRole('radio', { name: 'Teste', exact: true }).click();
    await expect(page.getByText('Pronto, Teste.')).toBeVisible();

    // Pagamento: todo dia 5, com a próxima data mostrada antes de salvar
    await page.getByRole('button', { name: /Quando o dinheiro entra/ }).click();
    await page.getByRole('radio', { name: /Todo mês no mesmo dia/ }).click();
    await page.getByRole('radio', { name: 'Dia 5', exact: true }).click();
    await expect(page.getByText(/Seu próximo pagamento:/)).toBeVisible();
    await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    const profile = await (await page.request.get(`${API}/account/profile`, auth)).json();
    expect(profile.nickname).toBe('Teste');
    expect(profile.pay).toMatchObject({ mode: 'FIXED', day1: 5 });

    // Meta: tipo, valor e cor por toque; depois guardar R$ 50 no Hoje
    await page.getByRole('button', { name: 'Criar uma meta' }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('radio', { name: 'Viagem' }).click();
    await sheet.getByRole('button', { name: /^Usar R\$\s?3\.000/ }).click();
    await sheet.getByRole('button', { name: 'Continuar' }).click();
    await sheet.getByRole('button', { name: 'Criar meta' }).click();
    await expect(sheet).toBeHidden();

    await page.goto('/dashboard');
    await expect(page.getByText('Teste', { exact: false }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    const deposit = page.getByRole('dialog');
    await deposit.getByRole('button', { name: /^Usar R\$\s?50,00$/ }).click();
    await deposit.getByRole('button', { name: /^Guardar R\$/ }).click();
    await expect(deposit).toBeHidden();
    const goals = await (await page.request.get(`${API}/goals`, auth)).json();
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ name: 'Viagem', icon: 'viagem' });
    expect(Number(goals[0].saved)).toBe(50);
  });

  test('excluir conta apaga tudo e volta para o início', async () => {
    await page.goto('/more');
    await page.getByRole('button', { name: 'Excluir conta' }).click();
    await page.getByLabel('Confirme com sua senha', { exact: true }).fill(account.newPassword);
    await page.getByRole('button', { name: 'Excluir para sempre' }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/');
    expect((await apiLogin(page.request, account.newPassword)).status()).toBe(401);
  });
});
