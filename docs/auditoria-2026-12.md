# Auditoria geral do Finan+ (dezembro de 2026)

Revisão do app inteiro, feita em 17/12/2026 sobre a branch `claude/revisao-seguranca-2`.
Serve de linha de base: **daqui pra frente, cada revisão olha só o que mudou (o diff)**,
e os testes automáticos abaixo seguram o que já foi conferido.

Nenhuma revisão garante zero erro. O que impede o mesmo erro de voltar é ter teste para
ele, e é por isso que cada correção daqui tem um teste junto.

## Como foi checado

- Leitura de todas as rotas do servidor (`backend/src/routes`, `controllers`, `middlewares`, `lib`)
  e de todas as telas do app (`frontend/src/pages`, `components`, `lib`, `public/sw.js`).
- Ferramentas: `npm audit` (servidor e app), ESLint no app, testes unitários dos dois lados,
  testes de integração com Postgres de verdade e, agora, testes de ponta a ponta no navegador.
- Não há checagem de tipos: o projeto é JavaScript puro (sem TypeScript). Os contratos de
  entrada são conferidos com zod (`shared/contracts.mjs`), no app e no servidor.

## OWASP Top 10, item por item

| Item | Resultado |
|---|---|
| A01 Controle de acesso | OK. Toda consulta filtra pelo dono (`userId` do token): lançamentos, importação, categorias, limites, contas fixas (pagar/desfazer), resumo, chave do atalho. Teste de integração confere que uma conta não lê nem mexe na outra. |
| A02 Criptografia | OK. Senha com bcrypt; token HS256 com chave do ambiente; HTTPS no Firebase e no Render; chave do atalho comparada por hash em tempo constante. |
| A03 Injeção | OK. Banco só pelo Prisma (sem SQL montado à mão). Sem `dangerouslySetInnerHTML`; e-mail semanal escapa o texto. **Corrigido:** CSV exportado não vira fórmula no Excel. |
| A04 Design inseguro | **Corrigido:** link do atalho de outra pessoa salvava gasto sozinho. Agora salvar direto exige a chave pessoal (Mais > Atalho do iPhone); sem ela, abre o cartão de conferir. |
| A05 Configuração | OK. Helmet no servidor; CSP rígida no site (só scripts do próprio domínio), `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`. CORS só para o site, prévias `meufinanmais--*.web.app` e o endereço local de desenvolvimento. Limite de tamanho do corpo (10 kB; 150 kB na importação). |
| A06 Componentes vulneráveis | OK. `npm audit`: 0 falhas no servidor e no app. pdf.js com `isEvalSupported: false`. |
| A07 Autenticação | OK. Limite de tentativas por IP e por e-mail no login, cadastro, esqueci a senha e redefinição; senha vazada recusada; trocar senha e "Sair de todos os aparelhos" derrubam tokens antigos (`tokenVersion`); sessão renova sozinha até 30 dias sem uso, com teto de 1 ano. |
| A08 Integridade | OK. Deploy só depois dos testes passarem; migrações versionadas; dependências travadas no `package-lock`. |
| A09 Registro e monitoramento | Parcial e aceito: erros vão para o log do Render; não há alerta automático. |
| A10 SSRF | OK. O servidor só chama endereços fixos (senha vazada, IA do resumo, e-mail); nada vindo do usuário vira endereço. |

## O que foi corrigido nesta rodada

1. CSV exportado: texto que começa com `=`, `+`, `-` ou `@` entra como texto, não fórmula.
2. PDF escaneado grande (A3): o desenho tem teto de tamanho e a memória é liberada.
3. Atalho do iPhone: chave pessoal para salvar direto (link de terceiros abre o cartão).
4. Apagar categoria no mesmo instante em que um lançamento entra nela: resposta clara (409) em vez de erro 500.

## Testes automáticos

- Unitários: servidor e app (`npm test` em cada pasta).
- Integração com Postgres: `backend/test/integration`.
- **Ponta a ponta** (`frontend/e2e`, Playwright, tela de celular): cadastro, login, renovação
  do login, registrar por botão e por voz, atalho com chave (Desfazer e Editar) e sem chave,
  importar OFX, exportar CSV, trocar senha e excluir conta. Rodam no CI a cada push.

## Riscos aceitos (sabidos e combinados)

- Login guardado no `localStorage`: mitigado pela CSP rígida (nenhum script de fora roda).
  Cookie httpOnly foi descartado por ora.
- Sem 2FA e sem aviso de novo login: descartados por ora.
- "Sair" apaga o login só neste aparelho; para todos, existe "Sair de todos os aparelhos".
- A chave do atalho fica no banco como texto: ela só libera salvar um gasto sem conferir
  (não dá acesso à conta), e pode ser trocada em Mais a qualquer hora.
- Android: compartilhar do app do banco salva direto só com o Finan+ instalado na tela
  inicial; no navegador comum, abre o cartão de conferir.
- Sem alerta automático de erro em produção (ver A09).
- Arquivo principal do app com ~500 kB (160 kB compactado): funciona, mas pode ser dividido no futuro.

## Regra para as próximas revisões

Cada mudança nova chega com teste. A revisão olha só o diff da mudança contra esta linha de base;
o app inteiro só é revisto de novo se mudar algo estrutural (login, banco, hospedagem).

## Revisão completa de 18/12 (app inteiro)

**Conferido sem problema:** dono de cada dado em todas as rotas (userId), limites de tamanho e de pedidos (login por IP e por e-mail, voz 40/h, resumo IA 20/h, API 300/15 min), senha com bcrypt e checagem de senha vazada, token de troca de senha com hash e 30 min, comparação em tempo constante (chave do atalho, CRON_SECRET), CORS só com endereços conhecidos, helmet no servidor, contas apagadas em cascata, `npm audit` sem vulnerabilidades (front e back), nenhum segredo no histórico do Git.

**Corrigido:**
- Comprovante compartilhado só salva sozinho no app instalado, vindo do compartilhar e com menos de 2 minutos. Antes, outro site podia deixar um comprovante guardado que seria salvo depois.
- Fontes servidas pelo próprio app (sem Google Fonts): o IP do usuário não vai mais pro Google ao abrir o app, e a CSP ficou mais fechada.
- Cabeçalhos HSTS e COOP explícitos no Firebase.
- Política de privacidade agora diz que os nomes das categorias vão junto com o áudio pro Gemini.

**Fica pra depois (precisa de domínio, dinheiro ou equipe):** confirmação de e-mail no cadastro, verificação em duas etapas, alerta de login novo, bloqueio do app por inatividade, limites de pedidos que sobrevivem a reinício (Redis), alerta de erro em produção, Gemini pago (sem uso dos dados pra treino), teste de invasão externo, LGPD formal (encarregado de dados), backup testado com plano de recuperação.
