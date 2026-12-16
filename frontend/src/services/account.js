import api from './api';

export async function changePassword(currentPassword, newPassword) {
  await api.put('/account/password', { currentPassword, newPassword });
}

export async function deleteAccount(password) {
  await api.delete('/account', { data: { password } });
}
