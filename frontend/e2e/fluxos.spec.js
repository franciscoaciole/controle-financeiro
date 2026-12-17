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
    await page.goto('/more');
    await page.getByRole('button', { name: 'Trocar senha' }).click();
    await page.getByLabel('Senha atual', { exact: true }).fill(account.password);
    await page.getByLabel('Nova senha', { exact: true }).fill(account.newPassword);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await expect.poll(async () => (await apiLogin(page.request, account.newPassword)).status()).toBe(200);
    expect((await apiLogin(page.request, account.password)).status()).toBe(401);
    // Continua logado neste aparelho (o token novo veio na resposta)
    await page.goto('/more');
    await expect(page.getByRole('button', { name: 'Excluir conta' })).toBeVisible();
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
