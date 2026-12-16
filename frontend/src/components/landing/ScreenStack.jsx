import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './useReveal';

const SCREENS = [
  {
    src: '/landing/dashboard.webp',
    w: 1296,
    h: 629,
    tag: '01 · Início',
    title: 'O mês inteiro numa tela',
    text: 'Saldo, receitas e despesas do mês, gastos por categoria, evolução do saldo e o resumo escrito por IA.',
  },
  {
    src: '/landing/transacoes.webp',
    w: 1058,
    h: 768,
    tag: '02 · Transações',
    title: 'Lançar, buscar e importar',
    text: 'Lançamento rápido em uma frase, busca, filtros por mês e importação de extrato OFX ou CSV com prévia.',
  },
  {
    src: '/landing/categorias.webp',
    w: 1360,
    h: 389,
    tag: '03 · Categorias',
    title: 'Do seu jeito',
    text: 'As categorias já vêm prontas no cadastro e dá para criar, renomear e apagar as suas.',
  },
];

// Cartões que grudam no topo e se empilham: o de trás encolhe e escurece
// conforme o da frente chega. Escurece com brightness, não opacity, para o
// cartão de baixo não aparecer através dele.
function ScreenStack() {
  const listRef = useRef(null);

  useEffect(() => {
    const list = listRef.current;
    if (!list || prefersReducedMotion()) return undefined;
    const cards = [...list.querySelectorAll('[data-card]')];
    let frame = 0;

    function update() {
      frame = 0;
      cards.forEach((card, i) => {
        const next = cards[i + 1];
        const inner = card.firstElementChild;
        if (!next) {
          inner.style.transform = '';
          inner.style.filter = '';
          return;
        }
        const top = card.getBoundingClientRect().top;
        const nextTop = next.getBoundingClientRect().top;
        const gap = Math.max(0, nextTop - top);
        const span = window.innerHeight * 0.8;
        const progress = 1 - Math.min(gap / span, 1); // 0 longe, 1 coberto
        inner.style.transform = `scale(${1 - progress * 0.08})`;
        inner.style.filter = `brightness(${1 - progress * 0.55})`;
      });
    }

    function onScroll() {
      if (!frame) frame = requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <ol ref={listRef} className="flex flex-col gap-8 md:gap-16">
      {SCREENS.map((screen, i) => (
        <li
          key={screen.src}
          data-card
          className="md:sticky"
          style={{ top: `calc(96px + ${i * 22}px)` }}
        >
          <figure
            className="origin-top rounded-[24px] border border-white/10 bg-[#101015] p-3 md:p-4 shadow-[0_30px_90px_-40px_rgba(0,0,0,0.95)] will-change-transform"
          >
            <figcaption className="flex flex-col md:flex-row md:items-end md:justify-between gap-2 px-2 pt-1 pb-4">
              <div>
                <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-pos">{screen.tag}</p>
                <h3 className="font-display text-[22px] md:text-[26px] font-semibold tracking-tight mt-1">
                  {screen.title}
                </h3>
              </div>
              <p className="text-[13px] text-muted max-w-md md:text-right">{screen.text}</p>
            </figcaption>
            <img
              src={screen.src}
              width={screen.w}
              height={screen.h}
              loading="lazy"
              decoding="async"
              alt={`Tela de ${screen.tag.split('· ')[1]} do Finan+`}
              className="w-full h-auto rounded-[14px] border border-white/[0.06]"
            />
          </figure>
        </li>
      ))}
    </ol>
  );
}

export default ScreenStack;
