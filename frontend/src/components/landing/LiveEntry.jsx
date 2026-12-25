import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Sparkles } from 'lucide-react';
import { parseQuickEntry } from '../../lib/quickEntry';
import { buildDemoData } from '../../lib/demo/seed';
import { formatCurrency } from '../../lib/format';
import { formatISODate } from '../../lib/dates';
import { prefersReducedMotion } from './useReveal';
import { t, locale, getLang } from '../../i18n/idioma';
import { toPortugueseSpeech } from '../../lib/speechLanguages';

// Frases de exemplo no idioma do app: o leitor entende português, inglês e espanhol
// (as outras línguas passam pelo mesmo caminho da voz, em speechLanguages)
const EXAMPLES_BY_LANG = {
  pt: ['gastei 87,50 no mercado', 'uber 23 ontem', 'farmácia 32,90 dia 3', 'netflix 44,90', 'gasolina 150'],
  en: ['spent 87.50 at the market', 'uber 23 yesterday', 'pharmacy 32.90 on the 3rd', 'netflix 44.90', 'gasoline 150'],
  es: ['gasté 87,50 en el súper', 'uber 23 ayer', 'farmacia 32,90 el día 3', 'netflix 44,90', 'gasolina 150'],
};
// Função, não constante: o idioma é escolhido depois que o módulo carrega
const examples = () => EXAMPLES_BY_LANG[getLang()] || EXAMPLES_BY_LANG.pt;

function parseSaid(text, categories, now) {
  const lang = getLang();
  return parseQuickEntry(lang === 'pt' ? text : toPortugueseSpeech(text, lang), categories, now);
}

// Número que "corre" até o valor novo (some com a preferência de pouca animação)
function useAnimatedNumber(target) {
  const [value, setValue] = useState(target);
  const fromRef = useRef(target);

  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (reduced) {
      fromRef.current = target;
      return undefined;
    }
    const from = fromRef.current;
    const start = performance.now();
    let frame;
    function step(now) {
      const progress = Math.min((now - start) / 700, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (target - from) * eased;
      setValue(current);
      fromRef.current = current;
      if (progress < 1) frame = requestAnimationFrame(step);
    }
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, reduced]);

  return reduced ? target : value;
}

// Frase que se "fala" sozinha enquanto ninguém tocou num exemplo
function useTypewriter(active) {
  const [text, setText] = useState(examples()[0]);

  useEffect(() => {
    if (!active || prefersReducedMotion()) return undefined;
    let example = 0;
    let index = 0;
    let deleting = false;
    let timer;
    function tick() {
      const word = examples()[example];
      if (!deleting) {
        index += 1;
        setText(word.slice(0, index));
        if (index === word.length) {
          deleting = true;
          timer = setTimeout(tick, 1600);
          return;
        }
      } else {
        index -= 1;
        setText(word.slice(0, index));
        if (index === 0) {
          deleting = false;
          example = (example + 1) % examples().length;
        }
      }
      timer = setTimeout(tick, deleting ? 35 : 75);
    }
    timer = setTimeout(tick, 400);
    return () => clearTimeout(timer);
  }, [active]);

  return text;
}

const monthName = (d) => d.toLocaleDateString(locale(), { month: 'long' });

// Põe um elemento no lugar de {nome} dentro de um texto já traduzido
function withSlot(text, slot, node) {
  const [before, after = ''] = text.split(`{${slot}}`);
  return (
    <>
      {before}
      {node}
      {after}
    </>
  );
}

// O momento-assinatura da página: a pessoa toca numa frase como se falasse
// no microfone, vê o Finan+ separar valor, data e categoria e o saldo se mexer.
// Sem campo de texto, igual ao app: nada de teclado abrindo no celular.
function LiveEntry() {
  const now = useMemo(() => new Date(), []);
  const seed = useMemo(() => buildDemoData(now), [now]);
  const categories = seed.categories;
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

  const [entries, setEntries] = useState(() =>
    seed.transactions
      .filter((item) => item.date.startsWith(monthPrefix))
      .map((item) => ({ ...item, amount: Number(item.amount) })),
  );
  const [spoken, setSpoken] = useState(null);
  const [lastId, setLastId] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const timerRef = useRef(null);
  const nextIdRef = useRef(0);
  const typed = useTypewriter(spoken === null);

  useEffect(() => () => clearTimeout(timerRef.current), []);

  const byId = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c])), [categories]);
  const parsed = spoken ? parseSaid(spoken, categories, now) : null;
  const preview = parsed?.ok ? parsed.entry : null;

  const totals = useMemo(() => {
    let income = 0;
    const expense = {};
    for (const item of entries) {
      const cat = byId[item.categoryId];
      if (cat?.type === 'INCOME') income += item.amount;
      else {
        const name = cat?.name || t('Outros');
        expense[name] = (expense[name] || 0) + item.amount;
      }
    }
    const spent = Object.values(expense).reduce((a, b) => a + b, 0);
    const bars = Object.entries(expense)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return { income, spent, balance: income - spent, bars };
  }, [entries, byId]);

  const balance = useAnimatedNumber(totals.balance);
  const maxBar = totals.bars[0]?.[1] || 1;
  const lastEntry = entries.find((item) => item.id === lastId);
  const lastCategory = lastEntry ? byId[lastEntry.categoryId]?.name || t('Outros') : null;
  const lastIsIncome = lastEntry ? byId[lastEntry.categoryId]?.type === 'INCOME' : false;
  const topExpense = totals.bars[0]?.[0];

  function add(text) {
    const result = parseSaid(text, categories, now);
    if (!result.ok) {
      const text = result.message || t('Tente algo como "gastei 87,50 no mercado".');
      setError(text);
      setMessage(text);
      return;
    }
    setError('');
    nextIdRef.current += 1;
    const id = `live-${nextIdRef.current}`;
    const entry = { ...result.entry, id };
    setEntries((list) => [entry, ...list]);
    setLastId(id);
    const category = byId[entry.categoryId]?.name;
    setMessage(
      t('{descricao}: {valor} em {categoria}. Resultado atualizado.', {
        descricao: entry.description,
        valor: formatCurrency(entry.amount),
        categoria: category || t('Outros'),
      }),
    );
  }

  // Toque numa frase: mostra o que o Finan+ entendeu e lança logo depois
  function say(phrase) {
    clearTimeout(timerRef.current);
    setSpoken(phrase);
    timerRef.current = setTimeout(
      () => {
        add(phrase);
        setSpoken(null);
      },
      prefersReducedMotion() ? 0 : 900,
    );
  }

  return (
    <div className="relative w-full max-w-[460px] mx-auto">
      {/* Cartão principal: o "app" */}
      <div className="relative rounded-[22px] border border-white/10 bg-[#0e0e13]/85 backdrop-blur-2xl shadow-[0_40px_120px_-30px_rgba(0,0,0,0.9)] overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/[0.06]">
          <span className="font-mono text-[10.5px] tracking-[0.14em] uppercase text-muted">
            {t('O que você diria no microfone')}
          </span>
          <span className="flex gap-1.5" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-white/10" />
            <span className="w-2 h-2 rounded-full bg-white/10" />
            <span className="w-2 h-2 rounded-full bg-lime/70" />
          </span>
        </div>

        <div className="px-5 pt-4">
          <div
            className={`flex items-center gap-3 rounded-[14px] border px-4 py-3 transition ${
              spoken ? 'border-lime/50 bg-lime/[0.05]' : 'border-white/10 bg-white/[0.04]'
            }`}
          >
            <span
              aria-hidden="true"
              className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition ${
                spoken ? 'bg-lime text-bg' : 'bg-white/[0.08] text-muted'
              }`}
            >
              <Mic size={15} />
            </span>
            <p className="min-w-0 flex-1 truncate text-base sm:text-[15px]" aria-hidden="true">
              {spoken ? (
                <span className="text-text">“{spoken}”</span>
              ) : (
                <span className="text-muted">
                  {typed}
                  <span className="caret ml-px text-lime">|</span>
                </span>
              )}
            </p>
          </div>

          <p className="mt-3 text-[11px] text-muted">{t('Toque numa frase, como se falasse:')}</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={t('Frases de exemplo para lançar')}>
            {examples().slice(0, 4).map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => say(ex)}
                disabled={spoken !== null}
                className="min-h-11 rounded-full border border-white/12 bg-white/[0.04] px-3.5 text-[12.5px] text-text transition hover:border-lime/50 hover:text-lime focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 disabled:opacity-50"
              >
                {ex}
              </button>
            ))}
          </div>
        </div>

        {/* O que o Finan+ entendeu, ao vivo */}
        <div className="px-5 pt-3 min-h-[44px]" aria-hidden="true">
          {preview ? (
            <div className="flex flex-wrap gap-1.5 font-mono text-[10.5px]">
              <span className="px-2 py-1 rounded-md bg-white/[0.05] text-text">{preview.description}</span>
              <span className="px-2 py-1 rounded-md bg-neg/10 text-neg">{formatCurrency(preview.amount)}</span>
              <span className="px-2 py-1 rounded-md bg-white/[0.05] text-muted">{formatISODate(preview.date)}</span>
              <span className="px-2 py-1 rounded-md bg-lime/10 text-lime">
                {byId[preview.categoryId]?.name || t('sem categoria')}
              </span>
            </div>
          ) : null}
        </div>

        {/* Saldo e categorias se mexendo */}
        <div className="px-5 pt-3 pb-5">
          <p className="text-[11px] text-muted">
            {t('Resultado de {mes} até agora', { mes: monthName(now) })}
          </p>
          <p className="num text-[34px] font-semibold tracking-tight leading-tight">
            {formatCurrency(balance)}
          </p>

          <ul className="mt-4 flex flex-col gap-2.5">
            {totals.bars.map(([name, value]) => {
              const hit = name === lastCategory;
              return (
                <li key={name} className="grid grid-cols-[92px_1fr_auto] items-center gap-3 text-[11.5px]">
                  <span className={hit ? 'text-lime' : 'text-muted'}>{name}</span>
                  <span className="h-[6px] rounded-full bg-white/[0.05] overflow-hidden">
                    <span
                      className={`block h-full rounded-full transition-[width] duration-700 ease-out ${hit ? 'bg-lime' : 'bg-accent/60'}`}
                      style={{ width: `${Math.max(4, (value / maxBar) * 100)}%` }}
                    />
                  </span>
                  <span className="num text-text/80">{formatCurrency(value)}</span>
                </li>
              );
            })}
          </ul>

          {lastEntry && (
            <div key={lastEntry.id} className="entry-in mt-4 flex items-center justify-between rounded-[12px] border border-lime/20 bg-lime/[0.06] px-3.5 py-2.5 text-[12px]">
              <span className="truncate">
                {lastEntry.description} <span className="text-muted">· {lastCategory}</span>
              </span>
              <span className={`num shrink-0 ${lastIsIncome ? 'text-pos' : 'text-neg'}`}>
                {lastIsIncome ? '+' : '−'} {formatCurrency(lastEntry.amount)}
              </span>
            </div>
          )}
        </div>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {message}
      </p>
      {error && <p className="mt-3 text-[12px] text-neg text-center">{error}</p>}

      {/* Cartão de vidro flutuante: o resumo por IA */}
      <div className="float-slow hidden sm:block relative ml-auto mt-5 sm:mr-[-1.5rem] lg:mr-[-4rem] w-[230px] rounded-[16px] border border-white/10 bg-white/[0.06] backdrop-blur-xl p-3.5 shadow-2xl">
        <p className="flex items-center gap-1.5 font-mono text-[9.5px] tracking-[0.14em] uppercase text-lime">
          <Sparkles size={11} aria-hidden="true" /> {t('Resumo do mês · IA')}
        </p>
        <p className="mt-1.5 text-[11.5px] leading-snug text-text/85">
          {withSlot(t('O maior gasto até agora é {categoria}.'), 'categoria', <span className="text-text">{topExpense}</span>)}{' '}
          {t('E cada valor que a IA cita é conferido antes de aparecer.')}
        </p>
      </div>
    </div>
  );
}

export default LiveEntry;
