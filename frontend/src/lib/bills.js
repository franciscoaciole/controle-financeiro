// Como mostrar o vencimento das contas fixas. O servidor já manda
// a data do próximo vencimento, os dias que faltam e o status.
import { formatShortDate } from './format.js';
import { t } from '../i18n/idioma.js';

export const BILL_TONE = {
  overdue: 'text-neg bg-neg/10 border-neg/30',
  due_today: 'text-warn bg-warn/10 border-warn/30',
  due_soon: 'text-warn bg-warn/[0.06] border-warn/20',
  upcoming: 'text-muted bg-panel-strong border-panel-border',
  paused: 'text-muted-2 bg-panel-strong border-panel-border',
};

// "Venceu há 2 dias" / "Vence hoje" / "Vence amanhã" / "Vence em 4 dias" / "Vence 05 de jan."
export function dueLabel(item) {
  if (item.status === 'paused') return t('Pausada');
  const d = item.daysUntil;
  if (d < 0) return d === -1 ? t('Venceu há 1 dia') : t('Venceu há {n} dias', { n: -d });
  if (d === 0) return t('Vence hoje');
  if (d === 1) return t('Vence amanhã');
  if (d <= 7) return t('Vence em {n} dias', { n: d });
  return t('Vence {data}', { data: formatShortDate(`${item.dueDate}T00:00:00Z`) });
}

// Contas que pedem atenção agora: atrasadas, de hoje e dos próximos 7 dias
export function billsNeedingAttention(items = []) {
  return items.filter((i) => i.active && ['overdue', 'due_today', 'due_soon'].includes(i.status));
}

// Mês (AAAA-MM) do pagamento que "Desfazer" apaga: o deste mês
export function currentMonthOf(today) {
  return today.slice(0, 7);
}

// A conta que vence primeiro entre as que ainda faltam pagar no mês (ou null)
export function nextBill(items = []) {
  const open = items.filter(
    (i) => i.active && ['overdue', 'due_today', 'due_soon', 'upcoming'].includes(i.status)
  );
  open.sort((a, b) => a.daysUntil - b.daysUntil);
  return open[0] ?? null;
}

// Quanto de contas fixas ainda falta pagar antes do próximo pagamento (endKey,
// AAAA-MM-DD, fora). O servidor manda só o próximo vencimento ainda não pago
// de cada conta, que é justamente o que o dinheiro deste ciclo precisa cobrir.
export function pendingBefore(items = [], endKey) {
  const total = items
    .filter((i) => i.active && i.status !== 'paused' && i.dueDate < endKey)
    .reduce((sum, i) => sum + (Number(i.amount) || 0), 0);
  return Math.round(total * 100) / 100;
}
