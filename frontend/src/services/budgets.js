import api from './api';

// month no formato "AAAA-MM" (sem month = mês atual)
export async function getBudgets(month) {
  const response = await api.get('/budgets', { params: month ? { month } : undefined });
  return response.data;
}

export async function saveBudget(categoryId, amount) {
  const response = await api.put(`/budgets/${encodeURIComponent(categoryId)}`, { amount });
  return response.data;
}

export async function deleteBudget(categoryId) {
  await api.delete(`/budgets/${encodeURIComponent(categoryId)}`);
}
