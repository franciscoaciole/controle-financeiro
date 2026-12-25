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

// Palavras do dia a dia em inglês e espanhol (a voz e os comprovantes chegam nesses idiomas)
const OTHER_LANGUAGE_KEYWORDS = {
  'Salário': ['salary', 'paycheck', 'payroll', 'wage', 'salario', 'sueldo', 'nomina', 'nómina'],
  'Alimentação': ['groceries', 'grocery', 'supermarket', 'market', 'restaurant', 'bakery', 'lunch', 'dinner', 'breakfast', 'food', 'snack', 'coffee', 'pizza', 'super', 'restaurante', 'panaderia', 'panadería', 'almuerzo', 'cena', 'desayuno', 'comida', 'cafe', 'café'],
  'Transporte': ['gasoline', 'fuel', 'bus', 'subway', 'metro', 'parking', 'taxi', 'train', 'gasolina', 'combustible', 'autobus', 'autobús', 'colectivo', 'estacionamiento', 'aparcamiento', 'tren'],
  'Moradia': ['rent', 'electricity', 'power bill', 'water bill', 'internet', 'condo fee', 'alquiler', 'renta', 'luz', 'electricidad', 'agua', 'expensas', 'comunidad'],
  'Saúde': ['pharmacy', 'drugstore', 'medicine', 'doctor', 'dentist', 'gym', 'health insurance', 'farmacia', 'medicina', 'medicamento', 'medico', 'médico', 'dentista', 'gimnasio', 'seguro medico'],
  'Assinaturas': ['subscription', 'suscripcion', 'suscripción'],
  'Lazer': ['trip', 'travel', 'movies', 'cinema', 'concert', 'party', 'bar', 'park', 'viaje', 'paseo', 'cine', 'concierto', 'fiesta', 'parque'],
};

// Nome da categoria nos três idiomas: quem usa o app em inglês ou espanhol pode ter
// "Food" ou "Comida" no lugar de "Alimentação"
const CATEGORY_ALIASES = {
  'Salário': ['salary', 'salario'],
  'Alimentação': ['food', 'groceries', 'comida', 'alimentacion'],
  'Transporte': ['transportation', 'transport'],
  'Moradia': ['housing', 'home', 'rent', 'vivienda', 'hogar'],
  'Saúde': ['health', 'salud'],
  'Assinaturas': ['subscriptions', 'suscripciones'],
  'Entretenimento': ['entertainment', 'entretenimiento'],
  'Lazer': ['leisure', 'fun', 'ocio'],
};

function sameCategory(cat, categoryName) {
  const name = normalize(cat.name);
  return name === normalize(categoryName) || (CATEGORY_ALIASES[categoryName] || []).includes(name);
}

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
      const found = categories.find((cat) => sameCategory(cat, categoryName));
      if (found) return found.id;
    }
  }
  // Inglês e espanhol: só palavra inteira ("rent" não casa com "diferente")
  for (const [categoryName, keywords] of Object.entries(OTHER_LANGUAGE_KEYWORDS)) {
    if (!keywords.some((kw) => hasWord(normalizedDesc, kw))) continue;
    const found = categories.find((cat) => sameCategory(cat, categoryName));
    if (found) return found.id;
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

  for (const map of [CATEGORY_KEYWORDS, STATEMENT_KEYWORDS, OTHER_LANGUAGE_KEYWORDS]) {
    for (const [categoryName, keywords] of Object.entries(map)) {
      if (!keywords.some((kw) => hasWord(text, kw))) continue;
      const found = categories.find(
        (cat) => sameCategory(cat, categoryName) && (!kind || cat.type === kind)
      );
      if (found) return found.id;
    }
  }
  return null;
}
