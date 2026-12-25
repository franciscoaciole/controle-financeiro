import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Camera, Trash2, Plus, ArrowDownUp, Check } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useProfile } from '../hooks/useProfile';
import Avatar from '../components/Avatar';
import EditRow from '../components/inputs/EditRow';
import SpokenText from '../components/inputs/SpokenText';
import DayGrid from '../components/inputs/DayGrid';
import Switch from '../components/inputs/Switch';
import AmountPad from '../components/inputs/AmountPad';
import ConfirmDialog from '../components/ConfirmDialog';
import { GoalCreateSheet, GoalDepositSheet, ColorPicker, GoalBadge } from '../components/GoalSheets';
import { uploadAvatar, deleteAvatar } from '../services/profile';
import { getGoals, updateGoal, deleteGoal } from '../services/goals';
import { compressAvatar, avatarErrorMessage } from '../lib/avatarImage';
import { cacheProfile, readCachedProfile } from '../lib/profileStore';
import { displayName, nicknameSuggestions } from '../lib/greeting';
import { normalizePay, payCycle, nextPaydayLabel, payModeLabel } from '../lib/payCycle';
import { GOAL_PRESETS, DEADLINE_OPTIONS, deadlineFrom, goalProgress, colorOf } from '../lib/goals';
import { amountFromText } from '../lib/quickAdd';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { tap } from '../lib/tapInputs';
import { showToast, getErrorMessage } from '../lib/toast';
import { getLang, locale, msg, t } from '../i18n/idioma';

// As 4 formas de receber, em palavras da pessoa (não "modo FIXED")
const PAY_OPTIONS = [
  { mode: 'FIXED', title: msg('Todo mês no mesmo dia'), hint: msg('Salário, aposentadoria') },
  { mode: 'TWICE', title: msg('Duas vezes no mês'), hint: msg('Vale e salário, quinzena') },
  { mode: 'BUSINESS', title: msg('Num dia útil'), hint: msg('Ex.: 5º dia útil') },
  { mode: 'MONTH', title: msg('Varia'), hint: msg('Autônomo, bolsa, freela') },
];
const BUSINESS_DAYS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const card = (active) =>
  `min-h-[72px] rounded-[12px] border px-3 py-2.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
    active ? 'border-accent bg-accent/[0.08]' : 'border-panel-border hover:border-accent/40'
  }`;
const chip = (active) =>
  `min-h-11 rounded-full border px-4 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
    active ? 'border-accent bg-accent/[0.08] text-text font-semibold' : 'border-panel-border text-muted hover:text-text hover:border-accent/40'
  }`;
const primary = 'h-12 w-full rounded-[12px] bg-lime text-bg text-[14px] font-semibold disabled:opacity-40 inline-flex items-center justify-center gap-2';

// Perfil: quem a pessoa é pro app (nome e foto) e como o dinheiro dela anda
// (quando recebe e pra que está juntando). Uma linha aberta por vez, como nos
// ajustes do celular, para a tela não virar um formulário comprido.
function Profile() {
  const { user } = useAuth();
  const { profile, save } = useProfile();
  const [params] = useSearchParams();
  const [open, setOpen] = useState(() => params.get('abrir') || null);
  const isDemo = Boolean(user?.demo);
  const name = displayName(profile, user);

  // Link do Hoje (?abrir=meta) leva direto à parte certa e rola até ela
  useEffect(() => {
    const target = params.get('abrir');
    if (target) document.getElementById(`perfil-${target}`)?.scrollIntoView({ block: 'start' });
  }, [params]);

  const toggle = (key) => setOpen((current) => (current === key ? null : key));

  return (
    <div className="flex flex-1 flex-col w-full max-w-[560px]">
      <Link to="/more" className="inline-flex items-center gap-1.5 min-h-11 -ml-1 text-[13px] text-muted hover:text-text w-fit">
        <ArrowLeft size={16} aria-hidden="true" /> {t('Mais')}
      </Link>

      <PhotoHeader name={name} fullName={user?.name} profile={profile} isDemo={isDemo} />

      <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Você')}</h2>
      <div className="border-t border-panel-border">
        <EditRow label={t('Como te chamar')} value={name} open={open === 'nome'} onToggle={() => toggle('nome')}>
          <NicknameEditor profile={profile} user={user} save={save} />
        </EditRow>
      </div>

      <h2 id="perfil-pagamento" className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted scroll-mt-20">
        {t('Seu pagamento')}
      </h2>
      <div className="border-t border-panel-border">
        <EditRow
          label={t('Quando o dinheiro entra')}
          value={profile ? payModeLabel(profile.pay) : ''}
          open={open === 'pagamento'}
          onToggle={() => toggle('pagamento')}
        >
          <PayEditor key={JSON.stringify(profile?.pay)} pay={profile?.pay} save={save} onDone={() => setOpen(null)} />
        </EditRow>
      </div>
      <p className="text-[12px] text-muted mt-2 leading-relaxed">
        {t('O "pode gastar hoje" conta até o próximo pagamento. Se varia, conta até o fim do mês.')}
      </p>

      <h2 id="perfil-meta" className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted scroll-mt-20">
        {t('Sua meta')}
      </h2>
      <GoalSection open={open} toggle={toggle} />
    </div>
  );
}

// Foto: o celular reduz pra 256px antes de mandar (fica com uns 30 KB e sem a
// localização que a câmera grava). Sem foto, as iniciais no verde-lima.
function PhotoHeader({ name, fullName, profile, isDemo }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const hasPhoto = Boolean(profile?.avatarUpdatedAt);

  function update(changes) {
    const current = readCachedProfile() || profile || {};
    cacheProfile({ ...current, ...changes });
  }

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const blob = await compressAvatar(file);
      const { avatarUpdatedAt } = await uploadAvatar(blob);
      update({ avatarUpdatedAt });
      tap();
      showToast(t('Foto trocada.'), 'success');
    } catch (error) {
      showToast(avatarErrorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await deleteAvatar();
      update({ avatarUpdatedAt: null });
      showToast(t('Foto removida. Voltaram as iniciais.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para remover a foto.')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex items-center gap-4">
      <Avatar name={name || fullName || ''} version={profile?.avatarUpdatedAt} size={72} decorative={false} />
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-[22px] font-semibold tracking-tight truncate">{name || t('Seu perfil')}</h1>
        {isDemo ? (
          <p className="text-[12.5px] text-muted mt-1">{t('Na demonstração a foto fica desligada.')}</p>
        ) : (
          <div className="flex flex-wrap gap-2 mt-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full border border-panel-border text-[13px] hover:border-accent/40 disabled:opacity-60"
            >
              <Camera size={15} aria-hidden="true" />
              {busy ? t('Enviando…') : hasPhoto ? t('Trocar foto') : t('Pôr foto')}
            </button>
            {hasPhoto && (
              <button
                type="button"
                disabled={busy}
                onClick={remove}
                className="inline-flex items-center gap-1.5 min-h-11 px-3.5 rounded-full text-[13px] text-muted hover:text-text disabled:opacity-60"
              >
                <Trash2 size={15} aria-hidden="true" /> {t('Remover')}
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onFile} />
          </div>
        )}
      </div>
    </div>
  );
}

// Apelido: o único texto livre do app (combinado: a voz erra nome).
// Os toques prontos vêm do nome do cadastro; o microfone e o Digitar ficam abaixo.
function NicknameEditor({ profile, user, save }) {
  const [saving, setSaving] = useState(false);
  const current = profile?.nickname || '';

  async function apply(nickname) {
    if (nickname === current) return;
    setSaving(true);
    try {
      await save({ nickname });
      tap();
      showToast(nickname ? t('Pronto, {nome}.', { nome: nickname }) : t('Voltei a usar seu primeiro nome.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para salvar o apelido.')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div aria-busy={saving}>
      <SpokenText
        label={t('Apelido')}
        value={current}
        onChange={apply}
        suggestions={nicknameSuggestions(user?.name)}
        maxLength={20}
        speakHint={t('Fale como quer ser chamado')}
      />
      {current && (
        <button type="button" onClick={() => apply('')} className="mt-2 min-h-11 text-[13px] text-muted hover:text-text">
          {t('Usar meu primeiro nome')}
        </button>
      )}
    </div>
  );
}

// Dia do pagamento: escolhe a forma, depois o dia. A frase de baixo mostra na hora
// a próxima data, para a pessoa conferir se o app entendeu antes de salvar.
function PayEditor({ pay, save, onDone }) {
  const [draft, setDraft] = useState(() => ({ mode: 'MONTH', shiftWeekend: true, ...(pay || {}) }));
  const [saving, setSaving] = useState(false);
  const today = todayLocal();
  const ready = normalizePay(draft).mode === draft.mode;
  const preview = ready && draft.mode !== 'MONTH' ? payCycle(draft, today) : null;

  function setMode(mode) {
    tap();
    // Troca de forma recomeça os dias, para não herdar um dia que não faz sentido
    setDraft((d) => ({ mode, shiftWeekend: d.shiftWeekend !== false, day1: mode === 'BUSINESS' ? 5 : null, day2: null }));
  }

  async function submit() {
    setSaving(true);
    try {
      const value = normalizePay(draft);
      await save({ pay: value });
      tap();
      showToast(
        value.mode === 'MONTH' ? t('Pronto: conto pelo mês.') : t('Pronto: {forma}.', { forma: payModeLabel(value).toLowerCase() }),
        'success',
      );
      onDone();
    } catch (error) {
      setSaving(false);
      showToast(getErrorMessage(error, t('Não deu para salvar o pagamento.')));
    }
  }

  return (
    <div>
      <div role="radiogroup" aria-label={t('Como você recebe')} className="grid grid-cols-2 gap-2">
        {PAY_OPTIONS.map((o) => (
          <button key={o.mode} type="button" role="radio" aria-checked={draft.mode === o.mode} onClick={() => setMode(o.mode)} className={card(draft.mode === o.mode)}>
            <span className="block text-[13.5px] font-medium">{t(o.title)}</span>
            <span className="block text-[11.5px] text-muted mt-0.5">{t(o.hint)}</span>
          </button>
        ))}
      </div>

      {draft.mode === 'FIXED' && (
        <div className="mt-4">
          <p className="text-[13px] text-muted mb-2">{t('Em que dia cai?')}</p>
          <DayGrid label={t('Dia do pagamento')} value={draft.day1} onChange={(day1) => setDraft((d) => ({ ...d, day1 }))} />
        </div>
      )}

      {draft.mode === 'TWICE' && (
        <div className="mt-4">
          <p className="text-[13px] text-muted mb-2">{t('Toque nos dois dias')}</p>
          <TwoDayGrid draft={draft} setDraft={setDraft} />
        </div>
      )}

      {draft.mode === 'BUSINESS' && (
        <div className="mt-4">
          <p className="text-[13px] text-muted mb-2">{t('Qual dia útil?')}</p>
          <div role="radiogroup" aria-label={t('Dia útil do pagamento')} className="grid grid-cols-5 gap-1">
            {BUSINESS_DAYS.map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={draft.day1 === n}
                aria-label={t('{n}º dia útil', { n })}
                onClick={() => {
                  tap();
                  setDraft((d) => ({ ...d, day1: n }));
                }}
                className={`min-h-11 rounded-[10px] text-[14px] num transition ${draft.day1 === n ? 'bg-lime text-bg font-semibold' : 'hover:bg-white/[0.05]'}`}
              >
                {t('{n}º', { n })}
              </button>
            ))}
          </div>
          <p className="text-[11.5px] text-muted mt-2">{t('Conto sem sábado, domingo e feriado nacional.')}</p>
        </div>
      )}

      {(draft.mode === 'FIXED' || draft.mode === 'TWICE') && (
        <div className="mt-3">
          <Switch
            checked={draft.shiftWeekend !== false}
            onChange={(shiftWeekend) => setDraft((d) => ({ ...d, shiftWeekend }))}
            label={t('Fim de semana ou feriado adianta')}
            hint={t('Se cair num sábado, por exemplo, recebo na sexta')}
          />
        </div>
      )}

      <p className="text-[13px] mt-3 min-h-[20px]" aria-live="polite">
        {draft.mode === 'MONTH'
          ? t('Conto do dia 1º ao fim do mês, como sempre.')
          : preview
            ? t('Seu próximo pagamento: {data}.', { data: nextPaydayLabel(preview, today) })
            : ''}
      </p>

      <button type="button" disabled={!ready || saving} onClick={submit} className={`${primary} mt-3`}>
        <Check size={17} aria-hidden="true" />
        {saving ? t('Salvando…') : t('Salvar')}
      </button>
    </div>
  );
}

// Duas datas na mesma folhinha: o primeiro toque marca um dia, o segundo o outro.
// Tocar num dia marcado desmarca.
function TwoDayGrid({ draft, setDraft }) {
  const days = [draft.day1, draft.day2].filter(Boolean);
  function toggleDay(day) {
    tap();
    let next;
    if (days.includes(day)) next = days.filter((d) => d !== day);
    else if (days.length < 2) next = [...days, day];
    else next = [days[1], day];
    next.sort((a, b) => a - b);
    setDraft((d) => ({ ...d, day1: next[0] ?? null, day2: next[1] ?? null }));
  }
  return (
    <div role="group" aria-label={t('Dias do pagamento')} className="grid grid-cols-7 gap-1">
      {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
        const on = days.includes(day);
        return (
          <button
            key={day}
            type="button"
            aria-pressed={on}
            aria-label={t('Dia {dia}', { dia: day })}
            onClick={() => toggleDay(day)}
            className={`min-h-11 rounded-[10px] text-[14px] num transition ${on ? 'bg-lime text-bg font-semibold' : 'hover:bg-white/[0.05]'}`}
          >
            {day}
          </button>
        );
      })}
    </div>
  );
}

// A meta: o que se juntou, os últimos registros e cada coisa editável no lugar
function GoalSection({ open, toggle }) {
  const [goals, setGoals] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [sheet, setSheet] = useState(null); // 'create' | 'deposit' | 'delete'

  useEffect(() => {
    let alive = true;
    getGoals()
      .then((data) => alive && setGoals(data))
      .catch((error) => {
        if (!alive) return;
        setGoals([]);
        showToast(getErrorMessage(error, t('Não deu para carregar a meta.')));
      });
    return () => {
      alive = false;
    };
  }, [refresh]);

  const reload = () => setRefresh((n) => n + 1);
  const goal = goals?.[0] || null;

  async function change(changes, message) {
    try {
      await updateGoal(goal.id, changes);
      tap();
      if (message) showToast(message, 'success');
      reload();
      return true;
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para salvar a meta.')));
      return false;
    }
  }

  if (goals === null) {
    return <div className="h-[120px] rounded-[14px] bg-white/[0.03] animate-pulse" aria-label={t('Carregando a meta')} />;
  }

  if (!goal) {
    return (
      <>
        <button type="button" onClick={() => setSheet('create')} className={`${primary} mt-2`}>
          <Plus size={17} aria-hidden="true" /> {t('Criar uma meta')}
        </button>
        <p className="text-[12px] text-muted mt-2">{t('Viagem, reserva, celular novo… Uma de cada vez, pra dar foco.')}</p>
        {sheet === 'create' && <GoalCreateSheet onClose={() => setSheet(null)} onCreated={reload} />}
      </>
    );
  }

  const p = goalProgress(goal, todayLocal());
  const c = colorOf(goal.color);

  return (
    <div className="border-t border-panel-border">
      <div className="flex items-center gap-3 py-4">
        <GoalBadge icon={goal.icon} color={goal.color} size={48} />
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-medium truncate">{goal.name}</p>
          <p className="text-[12.5px] text-muted money">
            {t('{guardado} de {total}', { guardado: formatCurrency(p.saved), total: formatCurrency(p.target) })} · {p.percent}%
          </p>
          <div
            role="progressbar"
            aria-label={t('Progresso de {nome}', { nome: goal.name })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={p.percent}
            className="mt-2 h-1.5 rounded-full bg-white/[0.07] overflow-hidden"
          >
            <div className={`h-full rounded-full ${c.bar}`} style={{ width: `${Math.max(p.percent, p.saved > 0 ? 2 : 0)}%` }} />
          </div>
        </div>
      </div>

      <button type="button" onClick={() => setSheet('deposit')} className="w-full flex items-center gap-3 min-h-[56px] border-y border-panel-border text-left text-[14px]">
        <ArrowDownUp size={18} className="text-muted" aria-hidden="true" />
        <span className="flex-1">{t('Guardar ou tirar')}</span>
      </button>

      <EditRow label={t('Nome')} value={goal.name} open={open === 'meta-nome'} onToggle={() => toggle('meta-nome')}>
        <SpokenText
          label={t('Nome da meta')}
          value={goal.name}
          maxLength={40}
          suggestions={GOAL_PRESETS.filter((x) => x.icon !== 'outra').map((x) => t(x.name))}
          speakHint={t('Fale o nome da meta')}
          onChange={(name) => name !== goal.name && change({ name }, t('Nome trocado.'))}
        />
      </EditRow>

      <EditRow label={t('Cor')} value={t(c.label)} open={open === 'meta-cor'} onToggle={() => toggle('meta-cor')}>
        <ColorPicker value={goal.color} onChange={(color) => color !== goal.color && change({ color })} />
      </EditRow>

      <EditRow label={t('Quanto juntar')} value={formatCurrency(p.target)} open={open === 'meta-valor'} onToggle={() => toggle('meta-valor')}>
        <TargetEditor goal={goal} onSave={(target) => change({ target }, t('Valor da meta trocado.'))} />
      </EditRow>

      <EditRow label={t('Prazo')} value={goal.deadline ? formatDeadline(goal.deadline) : t('Sem prazo')} open={open === 'meta-prazo'} onToggle={() => toggle('meta-prazo')}>
        <div role="radiogroup" aria-label={t('Prazo da meta')} className="flex flex-wrap gap-2">
          {DEADLINE_OPTIONS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={m === 0 && !goal.deadline}
              onClick={() => change({ deadline: deadlineFrom(todayLocal(), m) }, m ? t('Prazo: {n} meses a partir de hoje.', { n: m }) : t('Meta sem prazo.'))}
              className={chip(m === 0 && !goal.deadline)}
            >
              {m === 0 ? t('Sem prazo') : t('{n} meses', { n: m })}
            </button>
          ))}
        </div>
        {p.perMonth ? <p className="text-[12.5px] text-muted mt-3 money">{t('Hoje dá {valor} por mês até o prazo.', { valor: formatCurrency(p.perMonth) })}</p> : null}
      </EditRow>

      {goal.deposits?.length > 0 && (
        <div className="py-4 border-b border-panel-border">
          <p className="text-[12px] text-muted mb-2">{t('Últimos registros')}</p>
          <ul className="space-y-1.5">
            {goal.deposits.map((d) => (
              <li key={d.id} className="flex justify-between text-[13px] money">
                <span className="text-muted">{formatDeadline(d.date)}</span>
                <span className={d.amount < 0 ? 'text-muted' : 'text-pos'}>
                  {d.amount < 0 ? '−' : '+'} {formatCurrency(Math.abs(d.amount))}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <button type="button" onClick={() => setSheet('delete')} className="mt-4 inline-flex items-center gap-2 min-h-11 text-[13px] text-neg">
        <Trash2 size={15} aria-hidden="true" /> {t('Apagar meta')}
      </button>

      {sheet === 'deposit' && <GoalDepositSheet goal={goal} onClose={() => setSheet(null)} onSaved={reload} />}
      <ConfirmDialog
        isOpen={sheet === 'delete'}
        title={t('Apagar a meta?')}
        message={t('"{nome}" e os {valor} registrados nela somem do app. O dinheiro em si não sai de lugar nenhum.', {
          nome: goal.name,
          valor: formatCurrency(p.saved),
        })}
        confirmLabel={t('Apagar meta')}
        onClose={() => setSheet(null)}
        onConfirm={async () => {
          try {
            await deleteGoal(goal.id);
            showToast(t('Meta apagada.'), 'success');
            setSheet(null);
            reload();
          } catch (error) {
            showToast(getErrorMessage(error, t('Não deu para apagar a meta.')));
          }
        }}
      />
    </div>
  );
}

function TargetEditor({ goal, onSave }) {
  const [text, setText] = useState(() => String(goal.target).replace('.', ','));
  const value = amountFromText(text) || 0;
  return (
    <div>
      <AmountPad value={text} onChange={setText} label={t('Quanto juntar')} quick={[1000, 3000, 5000, 10000]} onEnter={() => value > 0 && onSave(value)} />
      <button type="button" disabled={value <= 0 || value === Number(goal.target)} onClick={() => onSave(value)} className={`${primary} mt-3`}>
        {value > 0 ? t('Salvar {valor}', { valor: formatCurrency(value) }) : t('Salvar')}
      </button>
    </div>
  );
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
// Em português fica "5 de jan de 2027"; nos outros idiomas o Intl escreve ("Jan 5, 2027", "5 ene 2027")
function formatDeadline(key) {
  const [y, m, d] = key.split('-').map(Number);
  if (getLang() === 'pt') return `${d} de ${MONTHS[m - 1]} de ${y}`;
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export default Profile;
