import { useEffect, useRef } from 'react';

// Marca o elemento com data-shown="true" quando ele entra na tela (uma vez só).
// O CSS da classe .reveal faz a animação; sem JS ou com pouca animação, tudo aparece.
export function useReveal() {
  const ref = useRef(null);

  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    const items = root.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.setAttribute('data-shown', 'true'));
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-shown', 'true');
            observer.unobserve(entry.target);
          }
        }
      },
      // Começa a aparecer um pouco antes de entrar na tela: rolando rápido, nada fica apagado
      { rootMargin: '0px 0px 15% 0px', threshold: 0 },
    );
    items.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return ref;
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
