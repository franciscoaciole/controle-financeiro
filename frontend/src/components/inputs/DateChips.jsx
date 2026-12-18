import { useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { toISODate } from '../../lib/dates';

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

const DATE_OPTIONS = [
  { label: 'Hoje', offset: 0 },
  { label: 'Ontem', offset: 1 },
  { label: 'Anteontem', offset: 2 },
];

// Hoje, Ontem, Anteontem num toque; "Outro dia" abre o calendário do aparelho
// (é tocar, não digitar). O dia escolhido fora dos três aparece no próprio botão.
function DateChips({ date, onChange, label = 'Quando' }) {
  const pickerRef = useRef(null);
  const today = daysAgo(0);
  const isPreset = DATE_OPTIONS.some(({ offset }) => daysAgo(offset) === date);
  const chip = (active) =>
    `min-h-11 px-3 rounded-[8px] text-[13px] whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
      active ? 'bg-white/[0.07] text-text font-semibold' : 'text-muted hover:text-text'
    }`;

  function openPicker() {
    const input = pickerRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // alguns navegadores só abrem no toque direto no campo
      }
    }
    input.focus();
    input.click();
  }

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1">
      {DATE_OPTIONS.map(({ label: text, offset }) => {
        const value = daysAgo(offset);
        return (
          <button key={text} type="button" role="radio" aria-checked={date === value} onClick={() => onChange(value)} className={chip(date === value)}>
            {text}
          </button>
        );
      })}
      <span className="relative inline-flex">
        <button type="button" role="radio" aria-checked={!isPreset} onClick={openPicker} className={`${chip(!isPreset)} inline-flex items-center gap-1.5`}>
          <CalendarDays size={14} aria-hidden="true" />
          {isPreset ? 'Outro dia' : date.split('-').reverse().slice(0, 2).join('/')}
        </button>
        <input
          ref={pickerRef}
          type="date"
          max={today}
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          tabIndex={-1}
          aria-hidden="true"
          className="absolute inset-0 opacity-0 pointer-events-none"
        />
      </span>
    </div>
  );
}

export default DateChips;
