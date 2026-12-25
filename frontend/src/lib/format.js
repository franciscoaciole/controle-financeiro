import { locale } from '../i18n/idioma.js';

// A moeda é sempre o real; só a escrita segue o idioma ("R$ 6.287,65" / "R$6,287.65")
const currencies = {};
function currency() {
  // es-ES escreveria "1727,48 BRL": o espanhol usa a escrita do real no Brasil
  const tag = locale() === 'es-ES' ? 'pt-BR' : locale();
  currencies[tag] ??= new Intl.NumberFormat(tag, { style: 'currency', currency: 'BRL' });
  return currencies[tag];
}

// 6287.65 -> "R$ 6.287,65"
export function formatCurrency(value) {
  return currency().format(Number(value) || 0);
}

// As datas são gravadas como dia de calendário (em UTC).
// Mostrar em UTC evita que "11 de out." vire "10 de out." no fuso do Brasil.
export function formatShortDate(value) {
  return new Date(value).toLocaleDateString(locale(), {
    // "08 de out." no português; "Oct 8" e "8 oct" nos outros
    day: locale() === 'pt-BR' ? '2-digit' : 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}
