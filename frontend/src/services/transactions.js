import api from './api';
import { isDemo } from '../lib/demo/session';
import { runDemoRequest } from '../lib/demo/adapter';

export async function getSummary() {
  const response = await api.get('/transactions/summary');
  return response.data;
}

// Sem filtros traz tudo (exportação e busca). Filtros:
// { month: 'AAAA-MM' }, { from, to } (AAAA-MM-DD) e { limit: N } (até 200)
export async function getTransactions(params) {
  const response = await api.get('/transactions', params ? { params } : undefined);
  return response.data;
}

export async function createTransaction(data) {
  const response = await api.post('/transactions', data);
  return response.data;
}

export async function updateTransaction(id, data) {
  const response = await api.put(`/transactions/${id}`, data);
  return response.data;
}

export async function deleteTransaction(id) {
  await api.delete(`/transactions/${id}`);
}

// Usada quando a aba está fechando ou recarregando: com keepalive, o navegador
// termina de enviar a requisição mesmo depois que a página some.
export function deleteTransactionOnUnload(id) {
  if (isDemo()) {
    runDemoRequest({ method: 'delete', url: `/transactions/${encodeURIComponent(id)}` });
    return;
  }
  let token = null;
  try {
    token = localStorage.getItem('token');
  } catch {
    // sem armazenamento não há sessão para usar
  }
  if (!token) return;
  fetch(`${import.meta.env.VITE_API_URL}/transactions/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
    keepalive: true,
  }).catch(() => {});
}

export async function importTransactions(transactions) {
  const response = await api.post('/transactions/import', { transactions });
  return response.data;
}
