import { useState } from 'react';
import { Check } from 'lucide-react';
import Modal from './Modal';
import AmountPad from './inputs/AmountPad';
import SpokenText from './inputs/SpokenText';
import { createGoal, addDeposit, removeDeposit } from '../services/goals';
import { GOAL_PRESETS, GOAL_COLORS, DEADLINE_OPTIONS, deadlineFrom, goalProgress, colorOf } from '../lib/goals';
import { amountFromText } from '../lib/quickAdd';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { tap } from '../lib/tapInputs';
import { showToast, getErrorMessage } from '../lib/toast';

const STEP_TITLES = ['O que você quer juntar?', 'Quanto você quer juntar?', 'Cor e prazo'];

const chip = (active) =>
  `min-h-11 rounded-full border px-4 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
    active ? 'border-accent bg-accent/[0.08] text-text font-semibold' : 'border-panel-border text-muted hover:text-text hover:border-accent/40'
  }`;

// Criar a meta em 3 passos curtos, tudo por toque: um assunto por tela,
// e o passo atual aparece no topo (1 de 3) para a pessoa saber quanto falta.
export function GoalCreateSheet({ onClose, onCreated }) {
  const [step, setStep] = useState(0);
  const [preset, setPreset] = useState(null);
  const [name, setName] = useState('');
  const [amountText, setAmountText] = useState('');
  const [color, setColor] = useState('lime');
  const [months, setMonths] = useState(0);
  const [saving, setSaving] = useState(false);
  const today = todayLocal();
  const target = amountFromText(amountText) || 0;
  const deadline = deadlineFrom(today, months);
  const plan = goalProgress({ target, saved: 0, deadline }, today);

  function choose(p) {
    tap();
    setPreset(p);
    // "Outra meta" pede o nome; as outras já vêm com nome pronto (dá pra trocar depois)
    if (p.icon === 'outra') setName('');
    else {
      setName(p.name);
      setStep(1);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const goal = await createGoal({ name, icon: preset.icon, color, target, deadline });
      tap();
      showToast(`Meta "${goal.name}" criada.`, 'success');
      onCreated?.(goal);
      onClose();
    } catch (error) {
      setSaving(false);
      showToast(getErrorMessage(error, 'Não deu para criar a meta.'));
    }
  }

  return (
    <Modal title={STEP_TITLES[step]} onClose={onClose} variant="sheet" className="max-w-md p-5 md:p-6">
      <p className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted -mt-4 mb-4">Passo {step + 1} de 3</p>

      {step === 0 && (
        <div>
          <div role="radiogroup" aria-label="Tipo de meta" className="grid grid-cols-4 gap-2">
            {GOAL_PRESETS.map((p) => {
              const active = preset?.icon === p.icon;
              return (
                <button
                  key={p.icon}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => choose(p)}
                  className={`min-h-[76px] rounded-[12px] border flex flex-col items-center justify-center gap-1.5 px-1 text-[11.5px] leading-tight text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                    active ? 'border-accent bg-accent/[0.08] text-text' : 'border-panel-border text-muted hover:text-text'
                  }`}
                >
                  <p.Icon size={20} aria-hidden="true" />
                  {p.name}
                </button>
              );
            })}
          </div>
          {preset?.icon === 'outra' && (
            <div className="mt-4">
              <p className="text-[13px] text-muted mb-2">Qual o nome da meta?</p>
              <SpokenText label="Nome da meta" value={name} onChange={setName} maxLength={40} speakHint="Fale o nome da meta" />
              <button
                type="button"
                disabled={!name}
                onClick={() => setStep(1)}
                className="mt-4 h-12 w-full rounded-[12px] bg-lime text-bg text-[14px] font-semibold disabled:opacity-40"
              >
                Continuar
              </button>
            </div>
          )}
        </div>
      )}

      {step === 1 && (
        <div>
          <AmountPad
            value={amountText}
            onChange={setAmountText}
            label="Quanto juntar"
            quick={[500, 1000, 3000, 5000]}
            onEnter={() => target > 0 && setStep(2)}
          />
          <div className="flex gap-2 mt-3">
            <button type="button" onClick={() => setStep(0)} className="h-12 px-4 rounded-[12px] border border-panel-border text-[13px]">
              Voltar
            </button>
            <button
              type="button"
              disabled={target <= 0}
              onClick={() => setStep(2)}
              className="h-12 flex-1 rounded-[12px] bg-lime text-bg text-[14px] font-semibold disabled:opacity-40"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div>
          <p className="text-[13px] text-muted mb-2" id="goal-color">Cor</p>
          <ColorPicker value={color} onChange={setColor} labelledBy="goal-color" />

          <p className="text-[13px] text-muted mt-5 mb-2" id="goal-deadline">Prazo</p>
          <div role="radiogroup" aria-labelledby="goal-deadline" className="flex flex-wrap gap-2">
            {DEADLINE_OPTIONS.map((m) => (
              <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => { tap(); setMonths(m); }} className={chip(months === m)}>
                {m === 0 ? 'Sem prazo' : `${m} meses`}
              </button>
            ))}
          </div>
          {/* O prazo vira um número que a pessoa consegue seguir */}
          <p className="text-[13px] mt-3 min-h-[20px] money" aria-live="polite">
            {plan.perMonth ? `Dá ${formatCurrency(plan.perMonth)} por mês pra chegar lá.` : ''}
          </p>

          <div className="mt-4 rounded-[12px] border border-panel-border p-4 flex items-center gap-3">
            <GoalBadge icon={preset?.icon} color={color} />
            <div className="min-w-0">
              <p className="text-[14px] font-medium truncate">{name}</p>
              <p className="text-[12.5px] text-muted money">Juntar {formatCurrency(target)}</p>
            </div>
          </div>

          <div className="flex gap-2 mt-4">
            <button type="button" onClick={() => setStep(1)} className="h-12 px-4 rounded-[12px] border border-panel-border text-[13px]">
              Voltar
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={save}
              className="h-12 flex-1 rounded-[12px] bg-lime text-bg text-[14px] font-semibold disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <Check size={17} aria-hidden="true" />
              {saving ? 'Criando…' : 'Criar meta'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export function ColorPicker({ value, onChange, labelledBy }) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="flex gap-3">
      {GOAL_COLORS.map((c) => (
        <button
          key={c.key}
          type="button"
          role="radio"
          aria-checked={value === c.key}
          aria-label={c.label}
          onClick={() => {
            tap();
            onChange(c.key);
          }}
          className={`h-11 w-11 rounded-full flex items-center justify-center border-2 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
            value === c.key ? 'border-text' : 'border-transparent'
          }`}
        >
          <span className={`h-8 w-8 rounded-full ${c.bar} flex items-center justify-center`}>
            {value === c.key && <Check size={16} className="text-bg" aria-hidden="true" />}
          </span>
        </button>
      ))}
    </div>
  );
}

export function GoalBadge({ icon, color, size = 44 }) {
  const preset = GOAL_PRESETS.find((p) => p.icon === icon) || GOAL_PRESETS[GOAL_PRESETS.length - 1];
  const c = colorOf(color);
  return (
    <span style={{ width: size, height: size }} className={`rounded-[12px] ${c.soft} ${c.text} flex items-center justify-center shrink-0`} aria-hidden="true">
      <preset.Icon size={Math.round(size * 0.45)} />
    </span>
  );
}

// Guardar (ou tirar) dinheiro da meta. "Sobra de hoje" leva o que ainda dá
// pra gastar hoje direto pra meta: o jeito mais fácil de criar o hábito.
export function GoalDepositSheet({ goal, leftToday = 0, onClose, onSaved }) {
  const [mode, setMode] = useState('in');
  const [amountText, setAmountText] = useState('');
  const [saving, setSaving] = useState(false);
  const amount = amountFromText(amountText) || 0;
  const saved = Number(goal.saved) || 0;
  const withdraw = mode === 'out';
  const tooMuch = withdraw && amount > saved;
  const quick = withdraw ? [] : [10, 20, 50, 100];
  const leftover = Math.floor(Math.max(0, leftToday) * 100) / 100;

  async function save() {
    setSaving(true);
    try {
      const signed = withdraw ? -amount : amount;
      const dep = await addDeposit(goal.id, signed, todayLocal());
      tap();
      showToast(withdraw ? `Tirou ${formatCurrency(amount)} de ${goal.name}.` : `Guardou ${formatCurrency(amount)} em ${goal.name}.`, 'success', {
        actions: [
          {
            label: 'Desfazer',
            onClick: async () => {
              try {
                await removeDeposit(goal.id, dep.id);
                onSaved?.();
              } catch (error) {
                showToast(getErrorMessage(error, 'Não foi possível desfazer.'));
              }
            },
          },
        ],
        duration: 6000,
      });
      onSaved?.();
      onClose();
    } catch (error) {
      setSaving(false);
      showToast(getErrorMessage(error, 'Não deu para guardar agora.'));
    }
  }

  return (
    <Modal title={goal.name} onClose={onClose} variant="sheet" className="max-w-md p-5 md:p-6">
      <div role="radiogroup" aria-label="Guardar ou tirar" className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-panel-strong mb-4">
        {[
          ['in', 'Guardar'],
          ['out', 'Tirar'],
        ].map(([key, text]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={mode === key}
            disabled={key === 'out' && saved <= 0}
            onClick={() => {
              tap();
              setMode(key);
            }}
            className={`min-h-11 rounded-[9px] text-[13.5px] font-semibold transition disabled:opacity-40 ${mode === key ? 'bg-bg text-text' : 'text-muted'}`}
          >
            {text}
          </button>
        ))}
      </div>

      {!withdraw && leftover > 0 && (
        <button
          type="button"
          onClick={() => {
            tap();
            setAmountText(String(leftover).replace('.', ','));
          }}
          className={`${chip(false)} mb-3 money`}
        >
          Sobra de hoje: {formatCurrency(leftover)}
        </button>
      )}

      <AmountPad value={amountText} onChange={setAmountText} quick={quick} label={withdraw ? 'Quanto tirar' : 'Quanto guardar'} onEnter={() => amount > 0 && !tooMuch && save()} />

      <p className="text-[12.5px] text-muted mt-1 min-h-[18px] money" aria-live="polite">
        {tooMuch ? `Você tem ${formatCurrency(saved)} guardado.` : withdraw ? '' : 'Sai do "pode gastar hoje", mas não conta como gasto.'}
      </p>

      <button
        type="button"
        disabled={amount <= 0 || tooMuch || saving}
        onClick={save}
        className="mt-3 h-12 w-full rounded-[12px] bg-lime text-bg text-[14px] font-semibold disabled:opacity-40"
      >
        {saving ? 'Salvando…' : withdraw ? `Tirar ${amount > 0 ? formatCurrency(amount) : ''}` : `Guardar ${amount > 0 ? formatCurrency(amount) : ''}`}
      </button>
    </Modal>
  );
}
