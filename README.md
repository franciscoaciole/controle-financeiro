# Finan+

![Testes](https://github.com/franciscoaciole/controle-financeiro/actions/workflows/tests.yml/badge.svg)

Controle financeiro pessoal full stack, feito pra registrar gastos em segundos, sem digitar.

**[meufinanmais.web.app](https://meufinanmais.web.app)** · clique em **Ver demo** pra testar sem cadastro.

<img src="docs/mobile.png" alt="Tela Hoje no celular" width="260" /> <img src="docs/registro.png" alt="Registro de gasto pelo teclado de botões" width="260" />

## Destaques

- **Registro sem digitar:** teclado de valores, categorias em botões e voz ("gastei 25 no uber")
- **Lê comprovante:** print, foto ou PDF de Pix lido no próprio aparelho (OCR com Tesseract.js)
- **Importa extrato** OFX/CSV dos principais bancos, com aviso de repetidos
- **"Pode gastar hoje"** contado até o próximo salário, com metas e orçamento por categoria
- **Resumo do mês com IA** (Gemini), com checagem dos valores antes de exibir
- **PWA instalável**, com compartilhamento direto do app do banco no Android e atalho no iPhone

## Stack

React · Vite · Tailwind · Node.js · Express · Prisma · PostgreSQL (Neon) · JWT · zod · Gemini API

Deploy: Firebase Hosting (front) e Render (API), publicados pelo GitHub Actions depois dos testes.

## Rodar localmente

Precisa de Node.js 24 e um PostgreSQL. Copie os `.env.example` de `backend/` e `frontend/` para `.env` e preencha.

```bash
cd backend && npm install && npx prisma migrate deploy && npm start   # API em :3000
cd frontend && npm install && npm run dev                             # app em :5173
```

Testes: `npm test` em cada pasta.

## Mais detalhes

Decisões técnicas, segurança, testes, limitações e a lista completa de recursos: [docs/detalhes.md](docs/detalhes.md).

## Autor

**Francisco Aciole** · [LinkedIn](https://www.linkedin.com/in/franciscoaciole-/) · [GitHub](https://github.com/franciscoaciole) · Licença [MIT](LICENSE)
