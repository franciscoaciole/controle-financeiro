// Metas: os ícones e cores da lista fechada (iguais aos do servidor) e as contas da tela.
import { Plane, PiggyBank, Smartphone, Car, Home, GraduationCap, Gift, Target } from 'lucide-react';
import { msg } from '../i18n/idioma.js';

// Ordem = ordem na grade de escolha. name: sugestão de nome que o toque preenche
// (marcado com msg: a tela traduz com t(p.name))
export const GOAL_PRESETS = [
  { icon: 'viagem', name: msg('Viagem'), Icon: Plane },
  { icon: 'reserva', name: msg('Reserva'), Icon: PiggyBank },
  { icon: 'celular', name: msg('Celular novo'), Icon: Smartphone },
  { icon: 'carro', name: msg('Carro'), Icon: Car },
  { icon: 'casa', name: msg('Casa'), Icon: Home },
  { icon: 'estudos', name: msg('Estudos'), Icon: GraduationCap },
  { icon: 'presente', name: msg('Presente'), Icon: Gift },
  { icon: 'outra', name: msg('Outra meta'), Icon: Target },
];

// Só cores da paleta do app (sem cor nova)
export const GOAL_COLORS = [
  { key: 'lime', label: msg('Verde-lima'), text: 'text-lime', bar: 'bg-lime', soft: 'bg-lime/12' },
  { key: 'pos', label: msg('Verde'), text: 'text-pos', bar: 'bg-pos', soft: 'bg-pos/12' },
  { key: 'warn', label: msg('Amarelo'), text: 'text-warn', bar: 'bg-warn', soft: 'bg-warn/12' },
  { key: 'accent', label: msg('Creme'), text: 'text-accent', bar: 'bg-accent', soft: 'bg-accent/12' },
];

export const presetOf = (icon) => GOAL_PRESETS.find((p) => p.icon === icon) || GOAL_PRESETS[GOAL_PRESETS.length - 1];
export const colorOf = (key) => GOAL_COLORS.find((c) => c.key === key) || GOAL_COLORS[0];

// Prazo em toques: sem prazo, 3, 6 ou 12 meses a partir de hoje
export const DEADLINE_OPTIONS = [0, 3, 6, 12];

export function deadlineFrom(today, months) {
  if (!months) return null;
  const [y, m, d] = today.split('-').map(Number);
  const last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(y, m - 1 + months, Math.min(d, last)));
  return date.toISOString().slice(0, 10);
}

const round2 = (n) => Math.round(n * 100) / 100;

// Progresso e quanto guardar por mês para chegar no prazo
export function goalProgress(goal, today) {
  const target = Number(goal.target) || 0;
  const saved = Math.max(0, Number(goal.saved) || 0);
  const left = round2(Math.max(0, target - saved));
  const share = target > 0 ? Math.min(1, saved / target) : 0;
  let perMonth = null;
  if (goal.deadline && left > 0) {
    const [ty, tm, td] = today.split('-').map(Number);
    const [dy, dm, dd] = goal.deadline.split('-').map(Number);
    let months = (dy - ty) * 12 + (dm - tm) + (dd >= td ? 0 : -1);
    if (months < 1) months = 1;
    perMonth = round2(left / months);
  }
  return { saved: round2(saved), target: round2(target), left, share, percent: Math.floor(share * 100), done: left <= 0, perMonth };
}
