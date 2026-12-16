# Finan+ (frontend)

Site e app do Finan+, feitos com React 19, Vite e Tailwind CSS v4. A visão geral do projeto está no [README principal](../README.md).

## Rodar no computador

```bash
npm install
cp .env.example .env   # VITE_API_URL aponta para a API local
npm run dev            # abre em http://localhost:5173
```

## Comandos

- `npm run dev`: servidor de desenvolvimento
- `npm run build`: gera a versão de produção em `dist/`
- `npm run lint`: confere o código com o ESLint
- `npm test`: testes das regras em `src/lib` (extrato, frase falada, orçamento, contas fixas, datas)

## Publicação

O site fica no Firebase Hosting (https://meufinanmais.web.app), o único endereço oficial. Ele é publicado sozinho pelo GitHub Actions (`.github/workflows/deploy-frontend.yml`) depois que os testes passam na `main`. Para publicar na mão, a partir desta pasta:

```bash
npm install
firebase deploy --only hosting --project meufinanmais
```

O `firebase.json` roda o build antes, manda toda rota para o `index.html` (sem erro 404 ao recarregar), aplica os cabeçalhos de segurança e guarda os arquivos de `/assets` em cache por um ano. O endereço da API usado no build vem de `.env.production` (não é segredo).

O antigo endereço na Vercel (https://meufinanmais.vercel.app) redireciona tudo para o web.app com 301, mantendo o caminho. A Vercel continua gerando as prévias de cada branch.

## Pastas

- `src/pages`: uma tela por rota (Hoje, Extrato, Mês, Mais, Categorias, login e site)
- `src/components`: peças reutilizadas (modais, registro rápido, gráficos, esqueletos de carregamento)
- `src/lib`: regras sem tela, cobertas por testes em `test/`
- `src/services`: chamadas à API (e o modo demonstração, que responde no próprio navegador)
