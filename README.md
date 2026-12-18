# Finan+

![Testes](https://github.com/franciscoaciole/controle-financeiro/actions/workflows/tests.yml/badge.svg)

Aplicação web full stack de controle financeiro pessoal. Registre receitas e despesas, organize por categorias e acompanhe a evolução do saldo em um painel visual.

**Acesse:** https://meufinanmais.web.app (o antigo endereço na Vercel redireciona para cá)

> **Como testar:** clique em **Ver demo** na página inicial (ou abra `/demo`). A demonstração abre na hora, com quatro meses de dados fictícios, e tudo o que você mudar fica só no seu navegador. Para usar de verdade, crie uma conta em "Criar conta"; ela já nasce com as categorias padrão (Salário, Alimentação, Transporte, Moradia, Saúde, Assinaturas e Lazer).
>
> O backend roda em um plano gratuito, então a primeira visita depois de um período sem uso pode levar até 1 minuto. A página inicial já começa a acordar o servidor, e o login mostra um aviso enquanto isso.

## Funcionalidades

- Página de apresentação com um lançamento rápido de verdade para testar ali mesmo e o botão "Ver demo"
- Modo demonstração sem cadastro: as mesmas telas do app, respondidas por um "servidor de mentira" no navegador (adaptador do axios + sessionStorage), sem depender do backend e sem expor nenhuma conta real

- Cadastro e login com autenticação JWT e senhas protegidas com hash (bcrypt)
- Categorias padrão criadas automaticamente no cadastro de cada usuário
- CRUD de transações e de categorias, com avisos na tela de sucesso e de erro
- Registro sem digitar: teclado de valores em botões, categorias em botões com ícone (as mais usadas primeiro) e microfone ("gastei 25 no uber"), sempre com confirmação antes de salvar
- Dashboard com saldo total, receitas e despesas do mês, gastos por categoria e gráfico de evolução do saldo com filtro de período (1M, 3M, 6M e 1A)
- A frase falada é entendida no navegador: o app separa valor, data e categoria (ex.: "uber 25,90 ontem")
- Importação de extrato bancário em OFX ou CSV, com passo a passo de onde baixar o arquivo em cada banco (Nubank, Itaú, Inter, Bradesco, Banco do Brasil, Caixa, Santander, C6 e Mercado Pago), prévia só com toques, categoria sugerida pelo nome e pelo que a pessoa já usou, aviso de repetidos e importação em lote. Também fica na aba Mais
- Lançar pelo comprovante: a pessoa escolhe o print, a foto, o PDF ou o texto do comprovante (Pix, notificação do banco ou compra no cartão; PDF escaneado também, lendo a 1ª página como imagem) e o app lê valor, data, para quem e se é gasto ou receita, mostrando o cartão para conferir antes de salvar. No Android com o app instalado, dá para compartilhar o comprovante (print ou PDF) direto do app do banco para o Finan+ (Web Share Target); compartilhado assim (ou pelo atalho do iPhone), o gasto já é salvo na hora, na categoria que o texto indica ou na mais usada, e o aviso traz Desfazer e Editar. No iPhone e no iPad, um atalho do app Atalhos faz a mesma ponte (veja abaixo). No computador, basta colar o print (Ctrl+V ou ⌘V) ou arrastar a imagem ou o PDF pra tela. Na demonstração há um comprovante de exemplo para testar sem print
- A barra da demonstração deixa voltar ao site ou criar a conta a qualquer momento, e sair da demo apaga os dados de exemplo
- Quem já tem conta abre direto no app (aba Hoje), sem passar pela página de apresentação; o app instalado também abre na aba Hoje, e sem sessão vai para o login. A página continua a um toque em Mais > Sobre o Finan+
- Sessão longa: o token vale 30 dias e o servidor manda um novo (cabeçalho `X-Session-Token`, no máximo 1x por dia) enquanto a pessoa usa o app; quem abre o Finan+ ao menos uma vez por mês não é deslogado. Teto de um ano desde o login; sair, trocar a senha ou "Sair de todos os aparelhos" derrubam a sessão na hora
- Sessão vencida é conferida ao abrir (validade do token), para não mostrar o app de alguém que precisa entrar de novo
- Campo de senha com botão de mostrar/esconder (44 px, `aria-pressed`) e sem maiúscula automática ou corretor, que no iPhone mudavam a senha quando ela ficava visível
- Depois de uma atualização do site, se uma tela antiga não carregar, o app recarrega sozinho uma vez em vez de ficar em branco
- Perfil (Mais > Perfil): apelido usado na saudação do Hoje ("Boa noite, Chico"), avatar com as iniciais no verde-lima do trevo ou foto opcional, como a pessoa recebe e a meta. É o único lugar com texto livre (o apelido), porque a voz erra nome; mesmo assim, o nome do cadastro vira sugestão num toque
- Dia do pagamento: "pode gastar hoje" conta até o próximo salário, não até o fim do mês. Quatro formas, todas por toque: todo mês no mesmo dia, duas datas (vale e salário), Nº dia útil (sem fim de semana e feriado nacional, Sexta-feira Santa incluída) e "varia" (autônomo, bolsa, freela), que continua contando pelo mês. Pagamento que cai no sábado adianta pra sexta (dá pra desligar), e salário que entra até 3 dias antes conta pro ciclo novo. No dia do pagamento, o cartão pergunta "Já entrou?" e leva ao lançamento
- Meta com ícone e cor: tipo (viagem, reserva, celular…), valor e prazo em 3 passos curtos; o Hoje mostra a barra de progresso e o botão Guardar, com o atalho "Sobra de hoje". O que vai pra meta sai do "pode gastar", mas não conta como gasto
- Resumo do mês com IA: no Dashboard, o usuário escolhe um mês e recebe um texto curto, redigido por um LLM (Google Gemini), com o panorama de receitas e despesas, a categoria que mais pesou, a comparação com o mês anterior e uma sugestão prática
- Orçamento por categoria: um limite por mês para cada tipo de gasto, com barra que fica amarela a partir de 80% e vermelha quando passa, quanto falta ("faltam R$ 120 de mercado") e a projeção de fechamento do mês pelo ritmo atual
- Contas fixas (aluguel, internet, assinaturas): o painel mostra o que vence nos próximos 7 dias; o botão "Paguei" lança a despesa nas transações e pode ser desfeito
- Resumo semanal por e-mail (opcional): toda segunda, os gastos dos últimos 7 dias, as categorias perto do limite e as contas da semana, com prévia na tela e link de descadastro
- Tela de Transações com navegação por mês (entradas, saídas e saldo do período), lançamentos agrupados por dia com o saldo de cada dia, busca pela descrição (ignora acentos e procura em todos os meses) e filtro por receitas e despesas
- Exclusão com "Desfazer": a transação some na hora e só é apagada no servidor depois de 5 segundos, sem janela de confirmação
- Modo "esconder valores" (ícone de olho), que borra todos os valores em reais e fica salvo no navegador
- Gráfico de categorias clicável: cada categoria abre a lista de transações já filtrada por ela e pelo mês
- Tooltip do gráfico de evolução com o dia por extenso, o saldo e o que entrou e saiu no dia
- Atalhos de teclado: N (nova transação), B (buscar), H (esconder valores) e ? (ver atalhos)
- Esqueletos de carregamento no lugar de "Carregando..."
- Valores em reais e datas tratadas como dias de calendário, sem diferença de fuso
- Layout responsivo: barra lateral no computador e barra de navegação inferior no celular
- Instalável na tela de início do celular e do tablet, com nome e ícone próprios (testado no iPad)
- Tratamento de sessão expirada: o app encerra a sessão e leva o usuário de volta ao login
- Proteção contra envio repetido enquanto o salvamento está em andamento

### Compartilhar no iPhone e no iPad (app Atalhos)

O Safari não deixa um site aparecer na lista de Compartilhar. O atalho faz a ponte: lê o comprovante no próprio aparelho com o Texto ao Vivo da Apple, copia o texto e abre `/registrar`. O Finan+ abre o registro com o botão **Colar o comprovante**: um toque nele e outro no balão "Colar" do iPhone, e aparece o cartão de conferir. A rota exige login (e volta pra ela depois do login), limpa e corta o texto em 2.000 caracteres e nunca salva sozinha.

Montar uma vez no app Atalhos (nomes das ações em português podem variar um pouco com a versão do iOS):

1. Novo atalho, chamado **Finan+**.
2. Em Detalhes (ícone ⓘ), ligar **Mostrar na Folha de Compartilhamento** (*Show in Share Sheet*), com a entrada em **Imagens**, **PDFs** e **Arquivos**.
3. **Extrair Texto da Imagem** (*Extract Text from Image*) com a Entrada do Atalho.
4. **Copiar para a Área de Transferência** (*Copy to Clipboard*) com o Texto.
5. **Abrir URLs** (*Open URLs*) com `https://meufinanmais.web.app/registrar` digitado, sem variável.
6. Compartilhar o atalho e **Copiar Link do iCloud**. Esse link vai em `VITE_IOS_SHORTCUT_URL` (`frontend/.env.production`); com ele preenchido, o app mostra no iPhone o botão "Adicionar atalho ao Compartilhar do iPhone".

Quem preferir zero toque extra pode trocar os passos 4 e 5 por **Codificar URL** e abrir `https://meufinanmais.web.app/registrar?texto=` seguido do texto codificado (a variável precisa estar na URL). O app também entende `?text=`, `#texto=`, o texto sem nome e texto codificado duas vezes; se nada vier no endereço, cai no botão de colar.

## Telas

![Hoje: quanto dá pra gastar hoje](docs/hoje.png)

![Extrato](docs/extrato.png)

![Mês: orçamento por categoria](docs/mes.png)

### No celular

O app é responsivo e pode ser instalado na tela de início.

<img src="docs/mobile.png" alt="Tela Hoje no celular" width="280" /> <img src="docs/registro.png" alt="Registro de gasto pelo teclado de botões" width="280" />

## Tecnologias

**Frontend:** React, Vite, Tailwind CSS v4, React Router, Axios, Recharts, Lucide React, Tesseract.js (leitura do print no aparelho)

**Backend:** Node.js, Express, Prisma ORM v7 (driver adapter `pg`), JWT (jsonwebtoken), bcryptjs, helmet e express-rate-limit

**IA:** Google Gemini API (resumo do mês), chamada direta via REST, sem SDK

**Banco de dados:** PostgreSQL (Neon)

**Deploy:** Firebase Hosting (frontend, publicado pelo GitHub Actions depois dos testes) e Render (backend)

## Arquitetura

```
controle-financeiro/
├── backend/    API REST (Express + Prisma)
├── frontend/   Aplicação React (Vite)
└── shared/     Contrato da API (schemas zod usados pelos dois lados)
```

O frontend consome a API REST do backend. A autenticação usa token JWT enviado no cabeçalho `Authorization`. Para requisições com cabeçalho `Origin`, o CORS permite só os domínios do frontend em produção e, em desenvolvimento, o endereço local definido por `LOCAL_ORIGIN`.

## Decisões técnicas

- **Autenticação própria:** JWT implementado manualmente, para entender o fluxo completo de registro, login e rotas protegidas.
- **Cadastro atômico:** o usuário e as categorias padrão são criados na mesma transação do banco, então ou os dois existem ou nenhum.
- **Sugestão de categoria local:** correspondência por palavras-chave, sem chamada externa, para resposta instantânea e custo zero.
- **Leitura do extrato no navegador:** o arquivo é interpretado no frontend (OFX e CSV, com detecção de separador, colunas de débito/crédito, coluna de tipo "Entrada/Saída", valor em reais quando a fatura também traz dólar, arquivo sem cabeçalho e codificação UTF-8 ou Windows-1252), então nada sai do computador do usuário antes da confirmação na prévia. O leitor reconhece o banco pelo código do OFX ou pelas colunas do CSV e sabe se é conta ou fatura de cartão: na fatura, o pagamento da própria fatura já vem desmarcado para não virar receita.
- **Repetidos em dois níveis:** igual (mesma data, valor e descrição) e parecido (mesma data e valor, outro nome, como um Pix que você lançou com outro texto). Os dois começam desmarcados e com etiqueta; o identificador do OFX (FITID) também evita a mesma linha duas vezes no arquivo.
- **Passo a passo por banco com fonte:** os passos que vêm da página de ajuda do próprio banco aparecem com o selo "Passos da página de ajuda do banco"; os outros aparecem como passo geral, sem inventar nome de menu.
- **Print lido no aparelho, não na nuvem:** o print de comprovante tem nome, parte do CPF e dados de conta. O plano gratuito da API do Gemini permite que o Google use e revise o que é enviado, então a leitura é feita no próprio navegador com Tesseract.js (WebAssembly). O motor e o português ficam no próprio site (copiados de `node_modules` no build), carregados só no primeiro print e guardados no navegador; a política de segurança do site (CSP) liberou apenas `wasm-unsafe-eval`, sem scripts de fora. O texto lido passa por regras próprias (valor com rótulo "Valor", sem "saldo" ou "limite"; data sem ano no futuro vira o ano passado; "RS" e ponto decimal tolerados, erros comuns da leitura) e nada é salvo sem a confirmação.
- **Importação tudo ou nada:** o backend valida o lote inteiro (até 500 lançamentos) e confere se todas as categorias pertencem ao usuário antes de gravar; se uma linha for inválida, nada é salvo.
- **Resumo do mês com IA e reserva local:** o servidor calcula os totais do mês e monta um texto de referência com regras próprias. Esses totais vão para o Gemini, que só redige; o modelo não faz contas. Antes de exibir, o servidor confere se todo valor em reais citado pela IA existe nos dados enviados e descarta a resposta se não existir (proteção contra números inventados). Sem chave configurada, com erro, limite de uso ou demora acima de 8 segundos, o app mostra o texto local, então o recurso nunca fica fora do ar. A tela indica de onde veio o texto.
- **Datas como dia de calendário:** as datas são gravadas e exibidas em UTC, para uma transação de 11 de outubro continuar aparecendo como 11 de outubro em qualquer fuso.
- **Banco serverless:** Neon, que religa sozinho após inatividade, sem restauração manual. A troca veio depois de o plano gratuito do provedor anterior pausar o banco por inatividade.
- **Backend gratuito:** um serviço externo chama a rota leve `/ping` a cada poucos minutos para o servidor não "dormir", sem consultar o banco.
- **Migração no deploy:** no build do Render, o `postinstall` roda `prisma migrate deploy` (só lá, pela variável `RENDER`). Se a migração falhar, o build falha e a versão anterior continua no ar, em vez de subir um servidor que espera colunas que o banco ainda não tem.
- **Tipo da categoria travado quando em uso:** o sinal de cada lançamento vem do tipo da categoria (receita ou despesa). Por isso o tipo só muda enquanto a categoria não tem lançamentos, limite ou conta fixa; senão, todo o histórico mudaria de sinal.
- **Soma no banco e um mês por vez:** o orçamento e o resumo (saldo, gráfico diário e meses com lançamento) somam no PostgreSQL com `GROUP BY`, com índice em `(userId, date)`. As telas pedem só o que mostram: o Hoje busca o mês corrente e os 3 últimos, o Extrato busca um mês por vez (`?month=AAAA-MM`), o registro rápido usa os 200 mais recentes (`?limit=200`) e a importação confere repetidos só nas datas do arquivo (`?from=&to=`). O histórico inteiro só vem em "Ver todos", na busca e na exportação CSV.
- **"Hoje" no fuso do usuário:** o servidor roda em UTC, mas às 22h no Brasil já é o dia seguinte em UTC. O dia de hoje é lido no fuso do app (`APP_TIMEZONE`, padrão São Paulo) para uma conta que vence hoje não aparecer como atrasada.
- **Pagamento de conta fixa atômico:** a transação e o registro do pagamento são criados na mesma transação do banco. Um índice único em `(conta, mês)` impede pagar duas vezes o mesmo mês, mesmo com dois cliques simultâneos (o banco recusa e a API responde 409). Apagar a transação apaga o pagamento em cascata.
- **Job semanal idempotente:** o resumo por e-mail roda numa rota protegida por segredo (`CRON_SECRET`, comparado em tempo constante), chamada por um agendamento do GitHub Actions porque o Render grátis dorme e não tem cron. Antes de enviar, o servidor reserva `(usuário, semana)` numa tabela com índice único: chamar o job duas vezes não manda dois e-mails. Se o envio falha, a reserva é liberada para a próxima tentativa.
- **Contrato único com zod:** as regras de entrada e o formato das respostas das rotas principais (cadastro, login, lançamentos, categorias, resumo) ficam em `shared/contracts.mjs`. O backend valida o corpo com elas; o frontend confere antes de enviar (mesma frase de erro, sem esperar a rede) e confere a resposta ao receber. Em desenvolvimento, resposta fora do contrato quebra na hora; em produção só registra, para um campo a mais não derrubar o app. O arquivo recebe o zod de quem o usa, então funciona igual no Node (CommonJS) e no Vite, e o frontend importa só as funções usadas para o pacote ficar leve.
- **Ciclo do pagamento no front, cálculo puro:** `lib/payCycle.js` acha o último e o próximo pagamento olhando o mês anterior, o atual e o seguinte (um dia 1º que cai no domingo vira sexta, dia 30 do mês de antes). É uma função pura, testada com datas fixas (fim de semana, feriado, fevereiro, virada de ano), e o servidor só guarda a escolha. Sem perfil ou com o servidor fora, o app volta a contar pelo mês.
- **Foto pequena no próprio banco:** o Render grátis não guarda arquivo e o armazenamento do Firebase pede cartão. Então o celular corta, reduz pra 256 px e comprime (WebP, com JPEG de reserva) até uns 60 KB antes de enviar; redesenhar no canvas também tira o EXIF (localização da câmera). O servidor aceita no máximo 80 KB, confere os primeiros bytes do arquivo (não só o tipo que o navegador diz), limita 20 trocas por hora e guarda numa tabela à parte, pra foto nunca vir junto quando o app lê o usuário. Excluir a conta apaga em cascata.
- **Meta não é despesa:** guardar dinheiro vira um registro da meta (pode ser negativo, pra tirar), não uma transação. Assim o extrato e o resumo do mês não mostram "gasto" onde não houve, mas o "pode gastar hoje" desconta o que foi guardado no ciclo.
- **API sem cache no navegador:** toda resposta sai com `Cache-Control: no-store` e sem ETag. Com cache, o navegador revalidava (304) e devolvia junto o cabeçalho de renovação de um token antigo; depois de trocar a senha, o app voltava ao token velho e saía da conta. O teste de ponta a ponta pegou isso.
- **Perfil guardado no aparelho:** o apelido e o dia do pagamento ficam em cache local, então o Hoje abre já com a saudação e o ciclo certos, sem piscar "pelo mês" e depois trocar.
- **E-mail sem SDK e sem provedor obrigatório:** o envio usa a API HTTP do Resend com `fetch`. Sem `RESEND_API_KEY`, o envio é simulado e só registrado no log, o que permite testar o fluxo inteiro antes de ter conta.

## Segurança

- Senhas com hash (bcrypt); o login compara o hash mesmo quando o e-mail não existe, para dificultar descobrir quais e-mails têm conta
- Campos de autenticação, transações e categorias validados no servidor, independentemente do formulário usado
- Cada usuário acessa apenas os próprios dados, inclusive ao vincular transações a categorias
- Prints de comprovante são lidos no aparelho e não são enviados nem guardados
- Para o resumo com IA, só totais agregados por categoria saem do servidor: descrições de transações, nome e e-mail do usuário não são enviados, e a chave da API fica apenas no backend
- Limite de requisições por IP e limite de tentativas de login e cadastro
- A importação de extrato é a única rota com corpo maior (150 KB), com limite próprio de 10 importações por IP a cada 15 minutos
- Cabeçalhos de segurança (`helmet`), limite de 10 KB no corpo das demais requisições e CORS configurado só para os domínios do frontend (e o endereço local em desenvolvimento)
- O link de descadastro do e-mail é um token assinado com uma chave derivada, diferente da chave de login: ele não serve como sessão. O descadastro pede um clique (POST), porque leitores de e-mail abrem links sozinhos para checar segurança
- Nomes de categoria e descrições de contas são escapados no HTML do e-mail
- Variáveis sensíveis fora do repositório

## Testes

- **Unitários** (`npm test` no backend e no frontend): validações, importação, resumo do mês, IA simulada, leitores de extrato e da frase falada. Rodam com o banco simulado, em menos de 1 segundo.
- **Integração** (`npm run test:integration` no backend): sobem a API de verdade contra um PostgreSQL com as migrações aplicadas e passam pelos fluxos que importam: cadastro e login, sessão encerrada, categorias, lançamentos (criar, editar, apagar, filtros por mês), resumo, importação tudo-ou-nada e contas fixas. Um teste confere as respostas reais contra o contrato zod. Pegam o que o banco simulado esconde: consultas erradas, travas do banco (pagar a mesma conta duas vezes no mês) e apagar em cascata. Para rodar no computador, aponte `INTEGRATION_DATABASE_URL` para um Postgres local; os testes recusam qualquer banco que não seja `localhost`, porque apagam os dados.
- **Contrato no modo demonstração** (frontend): as respostas da demo passam pelos mesmos schemas da API, para a demo não divergir do app de verdade.
- **CI:** o GitHub Actions roda tudo a cada push (com um Postgres 16 descartável para a integração). O site só é publicado no Firebase depois que os testes passam na `main`.

## Limitações e próximos passos

- O token fica no `localStorage`; "Sair de todos os aparelhos" e a troca de senha invalidam as sessões abertas, mas um cookie `httpOnly` ainda seria mais seguro
- Não há recuperação de senha nem confirmação de e-mail (dependem de um domínio próprio para enviar e-mails)
- Os testes ainda não cobrem os componentes de tela (só as regras em `src/lib`)
- A importação foi testada com amostras montadas a partir dos formatos conhecidos de cada banco (OFX, CSV de conta e de fatura, débito/crédito, coluna de tipo, texto sem cabeçalho), não com arquivos reais de todos eles; algum banco pode precisar de ajuste
- A leitura de print acerta melhor em prints nítidos de comprovantes; em notificações cortadas ou fotos tortas, a pessoa ajusta no cartão de conferir. No iPhone o Safari não recebe compartilhamento de outros apps, por isso a ponte é o atalho do app Atalhos, que abre o Finan+ no Safari (pode pedir login uma vez lá, mesmo com o app na tela de início)
- Próximos passos: detecção automática de gastos recorrentes e sugestão de contas fixas a partir do extrato

## Como rodar localmente

Pré-requisitos: Node.js e um banco PostgreSQL (por exemplo, um projeto gratuito no Neon).

### Backend

```bash
cd backend
npm install
```

Copie `backend/.env.example` para `backend/.env` e substitua os valores de exemplo por suas configurações locais. Gere um `JWT_SECRET` aleatório com pelo menos 32 caracteres; não use o valor de exemplo. Para o resumo com IA, crie uma chave gratuita no Google AI Studio e coloque em `GEMINI_API_KEY` (opcional: sem ela, o resumo usa o texto local).

```bash
npx prisma generate
npx prisma migrate deploy
node src/server.js
```

A API sobe em `http://localhost:3000`.

### Frontend

```bash
cd frontend
npm install
```

Copie `frontend/.env.example` para `frontend/.env`. Ajuste `VITE_API_URL` se a API local estiver em outro endereço.

```bash
npm run dev
```

O app abre em `http://localhost:5173`.

## Licença

MIT. Veja [LICENSE](LICENSE).

## Autor

Francisco Aciole dos Santos Júnior

- GitHub: [franciscoaciole](https://github.com/franciscoaciole)
- LinkedIn: [franciscoaciole](https://www.linkedin.com/in/franciscoaciole-/)
