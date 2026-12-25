import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from './useReveal';
import { t, msg } from '../../i18n/idioma';

const SCREENS = [
  {
    id: 'hoje',
    src: '/landing/hoje.webp',
    mobile: '/landing/hoje-mobile.webp',
    w: 1280,
    h: 621,
    label: msg('Hoje'),
    text: msg('Quanto dá pra gastar hoje, a próxima conta e os últimos lançamentos.'),
  },
  {
    id: 'extrato',
    src: '/landing/extrato.webp',
    mobile: '/landing/extrato-mobile.webp',
    w: 1280,
    h: 621,
    label: msg('Extrato'),
    text: msg('Tudo o que entrou e saiu, com busca, filtro por mês e importação de extrato OFX ou CSV.'),
  },
  {
    id: 'mes',
    src: '/landing/mes.webp',
    mobile: '/landing/mes-mobile.webp',
    w: 1280,
    h: 621,
    label: msg('Mês'),
    text: msg('Orçamento por categoria, contas fixas e análise do mês, cada um na sua aba.'),
  },
];

const INTERVAL = 6000;

// Abas com as telas reais. Trocam sozinhas a cada 6 s (a barra mostra o tempo),
// param quando o mouse ou o foco estão em cima, e respondem às setas do teclado.
function ScreenTabs() {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const [auto] = useState(() => !prefersReducedMotion());
  const tabsRef = useRef([]);

  useEffect(() => {
    if (!auto || paused) return undefined;
    const id = setTimeout(() => setActive((i) => (i + 1) % SCREENS.length), INTERVAL);
    return () => clearTimeout(id);
  }, [active, paused, auto]);

  function onKeyDown(e) {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (active + dir + SCREENS.length) % SCREENS.length;
    setActive(next);
    tabsRef.current[next]?.focus();
  }

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div role="tablist" aria-label={t('Telas do Finan+')} className="grid grid-cols-3 gap-2" onKeyDown={onKeyDown}>
        {SCREENS.map((s, i) => {
          const on = i === active;
          return (
            <button
              key={s.id}
              ref={(el) => (tabsRef.current[i] = el)}
              type="button"
              role="tab"
              id={`tab-${s.id}`}
              aria-selected={on}
              aria-controls={`painel-${s.id}`}
              tabIndex={on ? 0 : -1}
              onClick={() => setActive(i)}
              className={`group relative overflow-hidden rounded-[14px] border px-3 md:px-4 py-3 text-left transition ${
                on ? 'border-lime/40 bg-lime/[0.06]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
              }`}
            >
              <span className={`font-mono text-[10px] tracking-[0.16em] ${on ? 'text-lime' : 'text-muted'}`}>
                0{i + 1}
              </span>
              <span className={`block font-display text-[15px] md:text-[17px] font-semibold tracking-tight mt-0.5 ${on ? 'text-text' : 'text-muted'}`}>
                {t(s.label)}
              </span>
              <span className="hidden md:block text-[12px] text-muted leading-snug mt-1">{t(s.text)}</span>
              {on && auto && (
                <span
                  key={`${active}-${paused}`}
                  aria-hidden="true"
                  className="tab-progress absolute left-0 bottom-0 h-[2px] bg-lime"
                  style={{ animationDuration: `${INTERVAL}ms`, animationPlayState: paused ? 'paused' : 'running' }}
                />
              )}
            </button>
          );
        })}
      </div>

      <p className="md:hidden text-[13px] text-muted mt-3 min-h-[2.6em]">{t(SCREENS[active].text)}</p>

      <div className="relative mt-4 mx-auto max-w-[300px] md:max-w-none rounded-[28px] md:rounded-[22px] border border-white/10 bg-[#101015] p-2 md:p-3 shadow-[0_30px_90px_-40px_rgba(0,0,0,0.95)]">
        <div className="relative aspect-[500/900] md:aspect-[1280/621] overflow-hidden rounded-[20px] md:rounded-[14px] bg-[#0b0b10]">
          {SCREENS.map((s, i) => (
            <picture key={s.id}>
              {/* No celular, o print é do próprio celular: a tela larga ficaria ilegível em 300 px. */}
              <source media="(max-width: 767px)" srcSet={s.mobile} width={500} height={900} />
            <img
              id={`painel-${s.id}`}
              role="tabpanel"
              aria-labelledby={`tab-${s.id}`}
              aria-hidden={i !== active}
              src={s.src}
              width={s.w}
              height={s.h}
              loading={i === 0 ? 'eager' : 'lazy'}
              decoding="async"
              alt={t('Tela de {tela} do Finan+', { tela: t(s.label) })}
              className={`absolute inset-0 w-full h-full ${s.fit || 'object-cover object-top'} transition duration-500 ${
                i === active ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.02] pointer-events-none'
              }`}
            />
            </picture>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ScreenTabs;
