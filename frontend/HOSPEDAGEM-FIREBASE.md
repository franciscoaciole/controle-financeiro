# Finan+ no Firebase Hosting (finanmais.web.app, grátis)

Só o front (React) vai pro Firebase. A API continua no Render e o banco no Neon.
A Vercel continua no ar até você decidir tirar.

## Ordem
1. Mandar esta branch pra main (o Render publica sozinho o back com o CORS novo,
   que libera finanmais.web.app e finanmais.firebaseapp.com).
2. Criar o projeto e publicar, no PowerShell do PC:

```powershell
cd C:\dev\controle-financeiro
git pull
firebase projects:create finanmais --display-name "Finan+"
cd frontend
npm install
firebase deploy --only hosting
```

3. Pronto: https://finanmais.web.app

## Se o nome "finanmais" já tiver dono
Troque nos 3 lugares pelo nome livre (ex.: finan-mais, meufinanmais):
- `frontend/.firebaserc`
- `backend/src/server.js` (lista allowedOrigins)
- o comando `firebase projects:create`

## O que cada arquivo faz
- `firebase.json`: publica a pasta `dist`, roda `npm run build` antes, manda toda rota
  pro `index.html` (SPA, sem 404 no F5), repete os cabeçalhos de segurança da Vercel
  (CSP, microfone liberado só pro próprio site) e guarda os arquivos de `/assets` em cache por 1 ano.
- `.env.production`: endereço público da API usado no build (não é segredo).
