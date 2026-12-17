import { defineConfig, devices } from '@playwright/test';

// Testes de ponta a ponta: o app de verdade (build de produção) falando com o
// servidor de verdade e um Postgres de teste. No CI, o job "e2e" sobe os dois
// antes; localmente: servidor em :3000 e `npm run build && npx vite preview --port 4173`.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:4173',
    ...devices['Pixel 7'],
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
});
