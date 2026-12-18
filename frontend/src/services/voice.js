import api from './api';

// Manda a fala gravada e recebe o texto. Erros viram { code, message }
// para a tela explicar e seguir pelo teclado.
export async function transcribeVoice(blob, signal) {
  try {
    const { data } = await api.post('/voice/transcribe', blob, {
      headers: { 'Content-Type': (blob.type || 'audio/mp4').split(';')[0] },
      signal,
      timeout: 30000,
    });
    return data?.text || '';
  } catch (error) {
    const body = error?.response?.data;
    const code = body?.code || (error?.response ? 'transcribe' : 'network');
    throw Object.assign(new Error(body?.error || ''), { code });
  }
}
