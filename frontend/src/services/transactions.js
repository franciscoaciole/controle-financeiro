import api from './api';
import { isDemo } from '../lib/demo/session';
import { runDemoRequest } from '../lib/demo/adapter';
import { contracts, checkInput, checkResponse } from './contracts';

const { input, response: contract } = contracts;

export async function getSummary() {
  const { data } = await api.get('/transactions/summary');
  return checkResponse(contract.summary, data, 'resumo');
}

// Sem filtros traz tudo (exportação e busca). Filtros:
// { month: 'AAAA-MM' }, { from, to } (AAAA-MM-DD) e { limit: N } (até 200)
export async function getTransactions(params) {
  const { data } = await api.get('/transactions', params ? { params } : undefined);
  return checkResponse(contract.transactionList, data, 'lançamentos');
}

export async function createTransaction(payload) {
  checkInput(input.transactionCreate, payload);
  const { data } = await api.post('/transactions', payload);
  return checkResponse(contract.transaction, data, 'lançamento criado');
}

export async function updateTransaction(id, payload) {
  checkInput(input.transactionUpdate, payload);
  const { data } = await api.put(`/transactions/${id}`, payload);
  return checkResponse(contract.transaction, data, 'lançamento editado');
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
  const { data } = await api.post('/transactions/import', { transactions });
  return checkResponse(contract.import, data, 'importação');
}
