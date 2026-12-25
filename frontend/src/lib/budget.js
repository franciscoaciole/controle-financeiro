// Textos e cores do orçamento por categoria. O cálculo (gasto, status,
// projeção) vem pronto do servidor; aqui só se decide como mostrar.
import { formatCurrency } from './format.js';
import { t, msg, locale } from '../i18n/idioma.js';

// label e lead marcados com msg: a tela traduz com t(...)

export const STATUS_STYLE = {
  ok: { bar: 'bg-muted', text: 'text-muted', label: msg('Dentro do limite') },
  warning: { bar: 'bg-warn', text: 'text-warn', label: msg('Perto do limite') },
  over: { bar: 'bg-neg', text: 'text-neg', label: msg('Acima do limite') },
};

// A barra nunca passa de 100% da largura, mesmo com o limite estourado
export function barWidth(percent) {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.min(percent, 100);
}

// "Faltam R$ 120,00" / "Limite atingido" / "Passou R$ 50,00"
export function budgetMessage(item) {
  if (item.remaining > 0) return t('Faltam {valor}', { valor: formatCurrency(item.remaining) });
  if (item.remaining === 0) return t('Limite atingido');
  return t('Passou {valor}', { valor: formatCurrency(-item.remaining) });
}

// Aviso extra no mês em andamento, quando o ritmo de gasto vai estourar o limite
export function projectionMessage(item) {
  if (!item.projectedOver) return null;
  return t('No ritmo atual, fecha o mês em {valor}', { valor: formatCurrency(item.projected) });
}

// Risco de cada categoria, do pior para o melhor. A cor só aparece na exceção:
// passou (vermelho), vai passar ou está perto (âmbar), tranquilo (neutro).
export const RISK = {
  over: { order: 0, tone: 'neg', bar: 'bg-neg', text: 'text-neg', dash: 'text-neg', label: msg('Passou do limite') },
  soon: { order: 1, tone: 'warn', bar: 'bg-warn', text: 'text-warn', dash: 'text-warn', label: msg('Vai passar do limite no ritmo atual') },
  tight: { order: 2, tone: 'warn', bar: 'bg-warn', text: 'text-warn', dash: 'text-warn', label: msg('Perto do limite') },
  calm: { order: 3, tone: 'calm', bar: 'bg-muted', text: 'text-muted', dash: 'text-text/40', label: msg('Dentro do limite') },
};

export function budgetRisk(item) {
  if (!item) return null;
  if (item.remaining < 0) return 'over';
  if (item.projectedOver) return 'soon';
  if (item.status === 'warning' || item.remaining === 0) return 'tight';
  return 'calm';
}

// Um aviso só por categoria, o que mais importa agora
export function budgetNote(item) {
  const risk = budgetRisk(item);
  if (risk === 'over') return { risk, lead: msg('Passou'), amount: -item.remaining };
  if (risk === 'soon') return { risk, lead: msg('Vai passar'), amount: Math.max(0, item.projected - item.limit) };
  if (item.remaining === 0) return { risk, lead: msg('Limite atingido'), amount: null };
  return { risk, lead: msg('Faltam'), amount: item.remaining };
}

// Até onde o mês fecha, em % do limite (para o trecho tracejado da barra)
export function projectedWidth(item) {
  if (!item || item.projected == null || !(item.limit > 0)) return null;
  const pct = (item.projected / item.limit) * 100;
  return barWidth(pct);
}

// Quantas passaram e quantas vão passar, para o resumo no topo
export function riskCounts(items = []) {
  const counts = { over: 0, soon: 0 };
  for (const item of items) {
    const risk = budgetRisk(item);
    if (risk === 'over') counts.over += 1;
    if (risk === 'soon') counts.soon += 1;
  }
  return counts;
}

// Junta as categorias de despesa com o relatório do servidor:
// quem tem limite vem com os números, quem não tem aparece para definir.
export function mergeBudgets(categories, report) {
  const byCategory = new Map((report?.items || []).map((i) => [i.categoryId, i]));
  return categories
    .filter((c) => c.type === 'EXPENSE')
    .map((c) => ({ category: c, budget: byCategory.get(c.id) || null }))
    .sort((a, b) => {
      // com limite primeiro, pelo risco (passou, vai passar, perto, tranquilo)
      // e dentro do mesmo risco pelo mais apertado; sem limite no fim, em ordem alfabética
      if (a.budget && b.budget) {
        const byRisk = RISK[budgetRisk(a.budget)].order - RISK[budgetRisk(b.budget)].order;
        return byRisk || b.budget.percent - a.budget.percent;
      }
      if (a.budget) return -1;
      if (b.budget) return 1;
      return a.category.name.localeCompare(b.category.name, locale());
    });
}
