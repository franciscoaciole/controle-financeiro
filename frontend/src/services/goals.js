import api from './api';

// from (AAAA-MM-DD): devolve também savedSince, o guardado desde essa data
export async function getGoals(from) {
  const { data } = await api.get('/goals', { params: from ? { from } : undefined });
  return data;
}

export async function createGoal(goal) {
  const { data } = await api.post('/goals', goal);
  return data;
}

export async function updateGoal(id, changes) {
  const { data } = await api.put(`/goals/${id}`, changes);
  return data;
}

export async function deleteGoal(id) {
  await api.delete(`/goals/${id}`);
}

// amount > 0 guarda, < 0 tira
export async function addDeposit(goalId, amount, date) {
  const { data } = await api.post(`/goals/${goalId}/deposits`, { amount, date });
  return data;
}

export async function removeDeposit(goalId, depositId) {
  await api.delete(`/goals/${goalId}/deposits/${depositId}`);
}
