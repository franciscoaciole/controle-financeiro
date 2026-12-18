import api from './api';

// { onWaitlist, joinedAt, canSeeNumbers }
export async function getPremiumStatus() {
  const { data } = await api.get('/premium');
  return data;
}

export async function joinPremiumWaitlist() {
  const { data } = await api.post('/premium/waitlist');
  return data;
}

export async function leavePremiumWaitlist() {
  const { data } = await api.delete('/premium/waitlist');
  return data;
}

// Números dos testadores: só a conta do dono recebe (os outros levam 404)
export async function getTesterMetrics() {
  const { data } = await api.get('/admin/metrics');
  return data;
}
