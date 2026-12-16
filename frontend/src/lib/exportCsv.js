// Gera o CSV no próprio navegador: nada sai do aparelho além do download.
// Separador ";" e BOM para o Excel em português abrir com acentos e colunas certas.
function cell(value) {
  const text = String(value ?? '');
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function transactionsToCsv(transactions) {
  const header = ['Data', 'Descrição', 'Categoria', 'Tipo', 'Valor'];
  const rows = [...transactions]
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .map((t) => {
      const income = t.category?.type === 'INCOME';
      const amount = Math.abs(Number(t.amount)).toFixed(2).replace('.', ',');
      return [
        String(t.date).slice(0, 10),
        t.description,
        t.category?.name ?? '',
        income ? 'Entrada' : 'Saída',
        income ? amount : `-${amount}`,
      ];
    });
  return '﻿' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
}

export function downloadCsv(content, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
