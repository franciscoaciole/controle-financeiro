// Textos e cores do orçamento por categoria. O cálculo (gasto, status,
// projeção) vem pronto do servidor; aqui só se decide como mostrar.
import { formatCurrency } from './format.js';

export const STATUS_STYLE = {
  ok: { bar: 'bg-pos', text: 'text-pos', label: 'Dentro do limite' },
  warning: { bar: 'bg-warn', text: 'text-warn', label: 'Perto do limite' },
  over: { bar: 'bg-neg', text: 'text-neg', label: 'Acima do limite' },
};

// A barra nunca passa de 100% da largura, mesmo com o limite estourado
export function barWidth(percent) {
  if (!Number.isFinite(percent) || percent <= 0) return 0;
  return Math.min(percent, 100);
}

// "Faltam R$ 120,00" / "Limite atingido" / "Passou R$ 50,00"
export function budgetMessage(item) {
  if (item.remaining > 0) return `Faltam ${formatCurrency(item.remaining)}`;
  if (item.remaining === 0) return 'Limite atingido';
  return `Passou ${formatCurrency(-item.remaining)}`;
}

// Aviso extra no mês em andamento, quando o ritmo de gasto vai estourar o limite
export function projectionMessage(item) {
  if (!item.projectedOver) return null;
  return `No ritmo atual, fecha o mês em ${formatCurrency(item.projected)}`;
}

// Junta as categorias de despesa com o relatório do servidor:
// quem tem limite vem com os números, quem não tem aparece para definir.
export function mergeBudgets(categories, report) {
  const byCategory = new Map((report?.items || []).map((i) => [i.categoryId, i]));
  return categories
    .filter((c) => c.type === 'EXPENSE')
    .map((c) => ({ category: c, budget: byCategory.get(c.id) || null }))
    .sort((a, b) => {
      // com limite primeiro (do mais perto de estourar), depois em ordem alfabética
      if (a.budget && b.budget) return b.budget.percent - a.budget.percent;
      if (a.budget) return -1;
      if (b.budget) return 1;
      return a.category.name.localeCompare(b.category.name, 'pt-BR');
    });
}
