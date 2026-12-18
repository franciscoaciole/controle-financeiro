import { useCallback, useEffect, useState } from 'react';
import { getProfile, updateProfile } from '../services/profile';
import { cacheProfile, readCachedProfile, subscribeProfile } from '../lib/profileStore';

// Perfil da pessoa: começa do que está guardado no aparelho e atualiza do servidor.
// Sem perfil (servidor fora do ar), o app conta pelo mês, como sempre contou.
export function useProfile() {
  const [profile, setProfile] = useState(readCachedProfile);
  const [loaded, setLoaded] = useState(() => readCachedProfile() !== null);

  useEffect(() => subscribeProfile(setProfile), []);

  useEffect(() => {
    let alive = true;
    getProfile()
      .then((data) => alive && cacheProfile(data))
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
