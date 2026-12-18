import api from './api';

// { name, nickname, pay: { mode, day1, day2, shiftWeekend }, avatarUpdatedAt }
export async function getProfile() {
  const { data } = await api.get('/account/profile');
  return data;
}

// Manda só o que mudou: { nickname } ou { pay } ou os dois
export async function updateProfile(changes) {
  const { data } = await api.put('/account/profile', changes);
  return data;
}

// A foto vem como arquivo (Blob), já que o servidor guarda a imagem em si
export async function getAvatarBlob() {
  const { data } = await api.get('/account/avatar', { responseType: 'blob' });
  return data;
}

export async function uploadAvatar(blob) {
  const { data } = await api.put('/account/avatar', blob, { headers: { 'Content-Type': blob.type } });
  return data;
}

export async function deleteAvatar() {
  await api.delete('/account/avatar');
}
