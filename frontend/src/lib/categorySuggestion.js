// Palavras-chave associadas a cada categoria.
// A busca ignora maiúsculas/minúsculas e acentos.
const CATEGORY_KEYWORDS = {
  'Salário': ['salario', 'salário', 'pagamento', 'holerite', 'pix recebido'],
  'Alimentação': ['mercado', 'supermercado', 'ifood', 'restaurante', 'padaria', 'lanche', 'comida', 'almoco', 'almoço', 'jantar'],
  'Transporte': ['uber', '99', 'gasolina', 'combustivel', 'combustível', 'onibus', 'ônibus', 'metro', 'metrô', 'estacionamento'],
  'Moradia': ['aluguel', 'condominio', 'condomínio', 'luz', 'energia', 'agua', 'água', 'internet', 'gas', 'gás'],
  'Saúde': ['farmacia', 'farmácia', 'remedio', 'remédio', 'consulta', 'medico', 'médico', 'plano de saude', 'dentista', 'academia', 'smart fit', 'smartfit'],
  // Assinaturas = o que cobra todo mês sozinho; Lazer = saídas e diversão avulsa
  'Assinaturas': ['netflix', 'spotify', 'streaming', 'assinatura', 'prime video', 'disney', 'youtube premium', 'icloud'],
  'Entretenimento': ['netflix', 'spotify', 'streaming', 'cinema', 'show', 'jogo', 'game'],
  'Lazer': ['viagem', 'passeio', 'bar', 'balada', 'parque', 'cinema', 'show', 'jogo', 'game'],
};

export function normalize(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function suggestCategory(description, categories) {
  if (!description || description.trim().length < 3) return null;
  const normalizedDesc = normalize(description);

  for (const [categoryName, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    const matched = keywords.some((kw) => normalizedDesc.includes(normalize(kw)));
    if (matched) {
      const found = categories.find(
        (cat) => normalize(cat.name) === normalize(categoryName)
      );
      if (found) return found.id;
    }
  }
  return null;
}

// Termos que aparecem nos extratos dos bancos (além das palavras do dia a dia acima)
const STATEMENT_KEYWORDS = {
  'Alimentação': ['ifd', 'rappi', 'ze delivery', 'atacadao', 'assai', 'carrefour', 'pao de acucar', 'gbarbosa', 'acougue', 'hortifruti', 'mcdonalds', 'burger king', 'subway'],
  'Transporte': ['99app', '99 pop', 'cabify', 'posto', 'shell', 'ipiranga', 'petrobras', 'br mania', 'pedagio', 'sem parar', 'veloe', 'conectcar'],
  'Moradia': ['energisa', 'enel', 'cemig', 'copel', 'coelba', 'celpe', 'light', 'sabesp', 'deso', 'compesa', 'embasa', 'cagece', 'claro', 'vivo', 'tim'],
  'Saúde': ['drogaria', 'droga raia', 'drogasil', 'pague menos', 'panvel', 'unimed', 'hapvida', 'laboratorio'],
  'Assinaturas': ['amazon prime', 'globoplay', 'deezer', 'apple.com', 'google one', 'hbo', 'max.com', 'paramount', 'crunchyroll', 'chatgpt', 'openai'],
};

function hasWord(text, keyword) {
  const kw = normalize(keyword).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${kw}($|[^a-z0-9])`).test(text);
}

// Para extratos: casa palavras inteiras ("99" não casa com "R$ 99,90"; "bar" não casa com "barbearia")
// e só devolve categoria do tipo certo (gasto ou entrada).
export function suggestCategoryForKind(description, categories, kind) {
  if (!description || description.trim().length < 3) return null;
  const text = normalize(description);

  for (const map of [CATEGORY_KEYWORDS, STATEMENT_KEYWORDS]) {
    for (const [categoryName, keywords] of Object.entries(map)) {
      if (!keywords.some((kw) => hasWord(text, kw))) continue;
      const found = categories.find(
        (cat) => normalize(cat.name) === normalize(categoryName) && (!kind || cat.type === kind)
      );
      if (found) return found.id;
    }
  }
  return null;
}
