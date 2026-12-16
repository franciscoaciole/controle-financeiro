import { useEffect, useSyncExternalStore } from 'react';

// O servidor gratuito (Render) dorme quando fica parado e leva de 30 s a 1 min
// para acordar. Este gancho "cutuca" a rota /ping assim que a tela abre e conta
// para a interface em que pé está: checking -> (waking) -> ready | offline.
// A cutucada é compartilhada: a página inicial já começa a acordar o servidor
// e o login só herda o resultado.

const SLOW_AFTER_MS = 2500; // depois disso, avisamos que ele está acordando
const GIVE_UP_AFTER_MS = 90000;

let state = { status: 'checking', startedAt: 0 };
let started = false;
const listeners = new Set();

function set(status) {
  state = { ...state, status };
  listeners.forEach((fn) => fn(state));
}

async function ping() {
  const base = import.meta.env.VITE_API_URL;
  if (!base) {
    set('offline');
    return;
  }
  state.startedAt = Date.now();
  const slowTimer = setTimeout(() => {
    if (state.status === 'checking') set('waking');
  }, SLOW_AFTER_MS);

  // Tenta de novo a cada falha rápida até o limite (o Render às vezes devolve 502 enquanto sobe)
  while (Date.now() - state.startedAt < GIVE_UP_AFTER_MS) {
    const controller = new AbortController();
    const abort = setTimeout(() => controller.abort(), 60000);
    try {
      const res = await fetch(`${base}/ping`, { signal: controller.signal, cache: 'no-store' });
      clearTimeout(abort);
      if (res.ok) {
        clearTimeout(slowTimer);
        set('ready');
        return;
      }
    } catch {
      clearTimeout(abort);
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  clearTimeout(slowTimer);
  set('offline');
}

export function warmUpServer() {
  if (started) return;
  started = true;
  ping();
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const getSnapshot = () => state.status;

export function useServerStatus() {
  useEffect(() => {
    warmUpServer();
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot);
}
