// Passo a passo para baixar o extrato em cada banco.
// official: true só quando os passos vêm de uma página do próprio banco (fonte abaixo).
// Nos outros, o passo é geral: os nomes dos menus mudam de banco para banco.

const GENERAL_WEB = [
  'Entre no internet banking pelo computador. No app, nem todo banco deixa exportar.',
  'Abra o extrato da conta (ou a fatura do cartão) e escolha o período.',
  'Procure “Salvar”, “Exportar” ou “Baixar” e escolha OFX ou CSV.',
];

export const FORMAT_TIPS = [
  { format: 'OFX', text: 'Melhor opção. Vem com um código por lançamento, o que evita importar repetido. Às vezes aparece como “Money”.' },
  { format: 'CSV', text: 'Também funciona. É uma planilha simples com data, descrição e valor.' },
  { format: 'PDF', text: 'Não dá pra importar. Se o banco só oferecer PDF, tente pelo computador.' },
];

export const BANK_GUIDES = [
  {
    id: 'nubank',
    name: 'Nubank',
    initials: 'Nu',
    official: true,
    source: 'blog.nubank.com.br/extrato-bancario',
    app: [
      'Na tela inicial do app, toque no saldo da conta.',
      'Toque em “Pedir extrato”.',
      'Escolha o mês. O extrato chega no seu e-mail.',
    ],
    note: 'Se o e-mail trouxer o arquivo em OFX ou CSV, use esse. A fatura do cartão em CSV também funciona aqui.',
  },
  {
    id: 'itau',
    name: 'Itaú',
    initials: 'It',
    official: true,
    source: 'itau.com.br (Atendimento: como consultar o extrato)',
    app: [
      'Na tela inicial, toque em “Acessar extrato”.',
      'Toque no ícone de seta para baixo.',
      'Escolha o período e toque em “Gerar extrato”.',
    ],
    web: [
      'Entre em “Saldo e extrato da conta” e depois em “Ver extrato”.',
      'Toque em “Salvar como” e escolha o formato (prefira OFX).',
      'Toque em “Salvar”.',
    ],
    note: 'No app dá pra pegar até 90 dias e os semestres do ano. Períodos mais antigos, só pelo computador.',
  },
  {
    id: 'inter',
    name: 'Inter',
    initials: 'In',
    official: true,
    source: 'blog.inter.co/super-extrato-inter',
    web: [
      'No internet banking, entre em “Conta Digital” e depois em “Extrato”.',
      'Escolha o período.',
      'Exporte em OFX ou CSV.',
    ],
    note: 'Pelo app, o Inter exporta só em PDF. Use o computador para pegar OFX ou CSV.',
  },
  { id: 'bradesco', name: 'Bradesco', initials: 'Br', official: false, web: GENERAL_WEB },
  { id: 'bb', name: 'Banco do Brasil', initials: 'BB', official: false, web: GENERAL_WEB },
  { id: 'caixa', name: 'Caixa', initials: 'Cx', official: false, web: GENERAL_WEB },
  { id: 'santander', name: 'Santander', initials: 'Sa', official: false, web: GENERAL_WEB },
  {
    id: 'c6',
    name: 'C6 Bank',
    initials: 'C6',
    official: false,
    web: GENERAL_WEB,
    note: 'Na conta, o C6 pode oferecer só PDF. A fatura do cartão em CSV funciona aqui.',
  },
  {
    id: 'mercadopago',
    name: 'Mercado Pago',
    initials: 'MP',
    official: false,
    web: [
      'Entre no Mercado Pago pelo computador.',
      'Procure o relatório “Extrato de conta” e escolha o período.',
      'Baixe em CSV.',
    ],
  },
  { id: 'outro', name: 'Outro banco', initials: '+', official: false, web: GENERAL_WEB },
];

export function getBankGuide(id) {
  return BANK_GUIDES.find((b) => b.id === id) || null;
}
