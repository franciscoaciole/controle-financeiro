import api from './api';

export async function getBills() {
  const response = await api.get('/bills');
  return response.data;
}

export async function createBill(data) {
  const response = await api.post('/bills', data);
  return response.data;
}

export async function updateBill(id, data) {
  const response = await api.put(`/bills/${encodeURIComponent(id)}`, data);
  return response.data;
}

export async function deleteBill(id) {
  await api.delete(`/bills/${encodeURIComponent(id)}`);
}

// Sem month, o servidor paga o próximo vencimento em aberto
export async function payBill(id, data = {}) {
  const response = await api.post(`/bills/${encodeURIComponent(id)}/pay`, data);
  return response.data;
}

export async function unpayBill(id, month) {
  await api.delete(`/bills/${encodeURIComponent(id)}/pay/${encodeURIComponent(month)}`);
}
