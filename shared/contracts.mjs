// Contrato da API do Finan+: o mesmo arquivo vale para o backend e o frontend.
//
// Entradas (o que o app manda): o backend valida com estes esquemas e
// responde 400 com a mensagem do primeiro problema; o frontend confere antes
// de enviar, com a mesma regra e a mesma frase.
// Respostas (o que a API devolve): os testes de integração conferem as
// respostas reais contra estes esquemas, e o frontend confere o que chega.
//
// O zod vem de fora (buildContracts(z)): cada lado usa o seu, instalado na
// própria pasta. Assim esta pasta não precisa de package.json nem de install.

export const AMOUNT_RANGE_TEXT = 'R$ 0,01 e R$ 99.999.999,99';
export const MESSAGES = Object.freeze({
  description: 'Informe uma descrição de até 100 caracteres.',
  amount: `O valor deve estar entre ${AMOUNT_RANGE_TEXT}.`,
  date: 'Data inválida.',
  categoryRequired: 'Categoria é obrigatória.',
  categoryInvalid: 'Categoria inválida.',
  categoryName: 'Informe um nome de até 40 caracteres.',
  type: 'O tipo deve ser INCOME ou EXPENSE.',
  registerRequired: 'Nome, email e senha são obrigatórios.',
  name: 'O nome deve ter entre 2 e 60 caracteres.',
  email: 'Informe um email válido.',
  loginRequired: 'Email e senha são obrigatórios.',
  month: 'Mês inválido. Use o formato AAAA-MM.',
  resetLink: 'Este link expirou ou já foi usado. Peça um novo.',
});

// A coluna amount é Decimal(10, 2): no máximo 8 dígitos antes da vírgula
export const MAX_AMOUNT = 99999999.99;
export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72; // o bcrypt só considera os 72 primeiros BYTES
// Acento e emoji ocupam 2 a 4 bytes: 72 letras podiam passar de 72 bytes e o
// bcrypt ignorava o fim da senha sem avisar. Por isso a conta é em bytes.
export const MAX_PASSWORD_BYTES = 72;
export const PASSWORD_BYTES_MESSAGE = 'Senha longa demais. Use menos acentos ou emojis.';
export function passwordFitsBcrypt(value) {
  return typeof value === 'string' && new TextEncoder().encode(value).length <= MAX_PASSWORD_BYTES;
}
export const VALID_TYPES = ['INCOME', 'EXPENSE'];
const MIN_YEAR = 2000;
const MAX_YEAR = 2100;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Só AAAA-MM-DD, com horário ISO opcional
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

// Valor: número ou texto só com dígitos e ponto ("25.90"). Recusa "1e3",
// "-5", "0x10". Arredonda para centavos ANTES de checar o mínimo
// (0,001 viraria R$ 0,00).
export function toAmount(value) {
  let n;
  if (typeof value === 'number') {
    n = value;
  } else if (typeof value === 'string') {
    const text = value.trim();
    if (!/^\d+(\.\d+)?$/.test(text)) return null;
    n = Number(text);
  } else {
    return null;
  }
  if (!Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  if (rounded < 0.01 || rounded > MAX_AMOUNT) return null;
  return rounded;
}

// Data: confere se o dia existe (31/02 não vira 03/03) e a faixa de anos
export function toDate(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  const match = text.match(DATE_RE);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < MIN_YEAR || year > MAX_YEAR) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
    return null;
  }
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isMonthKey(value) {
  if (typeof value !== 'string') return false;
  const match = MONTH_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  return year >= MIN_YEAR && year <= MAX_YEAR;
}

// Primeira mensagem de erro de um safeParse (a que a tela mostra)
export function firstError(result, fallback = 'Dados inválidos.') {
  if (result.success) return null;
  return result.error.issues[0]?.message || fallback;
}

export function buildContracts(z) {
  // ---------- campos ----------
  const description = z
    .string({ error: MESSAGES.description })
    .trim()
    .min(1, { error: MESSAGES.description })
    .max(100, { error: MESSAGES.description });

  const amount = z.unknown().transform((value, ctx) => {
    const n = toAmount(value);
    if (n === null) {
      ctx.addIssue({ code: 'custom', message: MESSAGES.amount });
      return z.NEVER;
    }
    return n;
  });

  const date = z.unknown().transform((value, ctx) => {
    const d = toDate(value);
    if (!d) {
      ctx.addIssue({ code: 'custom', message: MESSAGES.date });
      return z.NEVER;
    }
    return d;
  });

  const categoryId = z.string({ error: MESSAGES.categoryRequired }).min(1, { error: MESSAGES.categoryRequired });
  const categoryName = z
    .string({ error: MESSAGES.categoryName })
    .trim()
    .min(1, { error: MESSAGES.categoryName })
    .max(40, { error: MESSAGES.categoryName });
  const categoryType = z.enum(VALID_TYPES, { error: MESSAGES.type });
  const month = z.string({ error: MESSAGES.month }).refine(isMonthKey, { error: MESSAGES.month });

  // ---------- entradas ----------
  // Cadastro: primeiro confere que os três vieram como texto, depois as regras
  const registerInput = z
    .object(
      {
        name: z.string({ error: MESSAGES.registerRequired }),
        email: z.string({ error: MESSAGES.registerRequired }),
        password: z.string({ error: MESSAGES.registerRequired }),
      },
      { error: MESSAGES.registerRequired },
    )
    .pipe(
      z.object({
        name: z.string().trim().min(2, { error: MESSAGES.name }).max(60, { error: MESSAGES.name }),
        email: z
          .string()
          .trim()
          .toLowerCase()
          .max(254, { error: MESSAGES.email })
          .regex(EMAIL_REGEX, { error: MESSAGES.email }),
        password: z
          .string()
          .min(MIN_PASSWORD, { error: `A senha deve ter entre ${MIN_PASSWORD} e ${MAX_PASSWORD} caracteres.` })
          .max(MAX_PASSWORD, { error: `A senha deve ter entre ${MIN_PASSWORD} e ${MAX_PASSWORD} caracteres.` })
          .refine(passwordFitsBcrypt, { error: PASSWORD_BYTES_MESSAGE }),
      }),
    );

  const loginInput = z.object(
    {
      email: z.string({ error: MESSAGES.loginRequired }).min(1, { error: MESSAGES.loginRequired }),
      password: z.string({ error: MESSAGES.loginRequired }).min(1, { error: MESSAGES.loginRequired }),
    },
    { error: MESSAGES.loginRequired },
  );

  // Esqueci a senha: o e-mail segue a regra do cadastro
  const passwordText = `A senha deve ter entre ${MIN_PASSWORD} e ${MAX_PASSWORD} caracteres.`;
  const forgotPasswordInput = z.object(
    {
      email: z
        .string({ error: MESSAGES.email })
        .trim()
        .toLowerCase()
        .max(254, { error: MESSAGES.email })
        .regex(EMAIL_REGEX, { error: MESSAGES.email }),
    },
    { error: MESSAGES.email },
  );
  // O código do link tem 43 caracteres (32 bytes em base64url)
  const resetPasswordInput = z.object(
    {
      token: z
        .string({ error: MESSAGES.resetLink })
        .regex(/^[A-Za-z0-9_-]{43}$/, { error: MESSAGES.resetLink }),
      password: z
        .string({ error: passwordText })
        .min(MIN_PASSWORD, { error: passwordText })
        .max(MAX_PASSWORD, { error: passwordText })
        .refine(passwordFitsBcrypt, { error: PASSWORD_BYTES_MESSAGE }),
    },
    { error: MESSAGES.resetLink },
  );

  const transactionCreateInput = z.object({ description, amount, date, categoryId });

  // Edição: só o que veio é conferido; o que não veio fica como está
  const transactionUpdateInput = z.object({
    description: description.optional(),
    amount: amount.optional(),
    date: date.optional(),
    categoryId: z.string({ error: MESSAGES.categoryInvalid }).min(1, { error: MESSAGES.categoryInvalid }).optional(),
  });

  const categoryCreateInput = z.object({ name: categoryName, type: categoryType });
  const categoryUpdateInput = z.object({ name: categoryName.optional(), type: categoryType.optional() });

  // ---------- respostas ----------
  // looseObject: campo novo na resposta não quebra o app antigo
  const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), { error: 'data em formato inválido' });
  // Decimal do Postgres chega como texto ("25.9"); o modo demo usa "25.90"
  const money = z.union([z.string().regex(/^\d+(\.\d+)?$/), z.number().finite()]);

  const user = z.looseObject({ id: z.string(), name: z.string(), email: z.string() });
  const loginResponse = z.looseObject({ token: z.string().min(1), user });
  const messageResponse = z.looseObject({ message: z.string() });

  const category = z.looseObject({
    id: z.string(),
    name: z.string(),
    type: categoryType,
  });
  const categoryList = z.array(category);

  const transaction = z.looseObject({
    id: z.string(),
    description: z.string(),
    amount: money,
    date: isoDate,
    categoryId: z.string(),
    category: category.optional(),
  });
  const transactionList = z.array(transaction.extend({ category }));
  const importResponse = z.looseObject({ imported: z.number().int().nonnegative() });

  const summary = z.looseObject({
    totalIncome: z.number(),
    totalExpense: z.number(),
    balance: z.number(),
    dailyData: z.array(
      z.looseObject({
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        balance: z.number(),
        income: z.number(),
        expense: z.number(),
      }),
    ),
    months: z.array(month),
  });

  const errorResponse = z.looseObject({ error: z.string() });

  return {
    fields: { description, amount, date, categoryId, categoryName, categoryType, month },
    input: {
      register: registerInput,
      login: loginInput,
      forgotPassword: forgotPasswordInput,
      resetPassword: resetPasswordInput,
      transactionCreate: transactionCreateInput,
      transactionUpdate: transactionUpdateInput,
      categoryCreate: categoryCreateInput,
      categoryUpdate: categoryUpdateInput,
    },
    response: {
      user,
      login: loginResponse,
      message: messageResponse,
      category,
      categoryList,
      transaction,
      transactionList,
      import: importResponse,
      summary,
      error: errorResponse,
    },
  };
}
