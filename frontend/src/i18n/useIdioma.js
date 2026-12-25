import { useSyncExternalStore } from 'react';
import { getLang, subscribe, setLang } from './idioma';

/** Idioma atual, redesenhando quem usa quando ele muda */
export function useIdioma() {
  const lang = useSyncExternalStore(subscribe, getLang, getLang);
  return { lang, setLang };
}
