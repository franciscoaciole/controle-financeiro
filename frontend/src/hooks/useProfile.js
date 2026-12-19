import { useCallback, useEffect, useState } from 'react';
import { getProfile, updateProfile } from '../services/profile';
import { cacheProfile, readCachedProfile, subscribeProfile, profileGeneration } from '../lib/profileStore';

// Cabeçalho, Hoje e Mais pedem o perfil ao mesmo tempo: uma busca serve a todos
let shared = null;
let sharedGeneration = -1;
function fetchProfileOnce() {
  if (!shared || sharedGeneration !== profileGeneration()) {
    sharedGeneration = profileGeneration();
    shared = getProfile().finally(() => {
      setTimeout(() => {
        shared = null;
      }, 5000);
    });
  }
  return shared;
}

// Perfil da pessoa: começa do que está guardado no aparelho e atualiza do servidor.
// Sem perfil (servidor fora do ar), o app conta pelo mês, como sempre contou.
export function useProfile() {
  const [profile, setProfile] = useState(readCachedProfile);
  const [loaded, setLoaded] = useState(() => readCachedProfile() !== null);

  useEffect(() => subscribeProfile(setProfile), []);

  useEffect(() => {
    let alive = true;
    const startedIn = profileGeneration();
    fetchProfileOnce()
      // Saiu da conta enquanto buscava: o perfil é da sessão anterior
      .then((data) => alive && startedIn === profileGeneration() && cacheProfile(data))
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
    };
  }, []);

  const save = useCallback(async (changes) => {
    const data = await updateProfile(changes);
    cacheProfile(data);
    return data;
  }, []);

  return { profile, loaded, save };
}
