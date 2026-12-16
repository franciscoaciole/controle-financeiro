# Ligar o "Esqueci a senha"

O código já está pronto e testado. Fica **desligado** (o link nem aparece no
login) até o servidor ter como mandar e-mail para qualquer pessoa, o que exige
um domínio próprio no Resend: o remetente de teste (`onboarding@resend.dev`)
só entrega para o dono da conta.

Liga sozinho quando o Render tiver as duas variáveis: `RESEND_API_KEY` e `MAIL_FROM`.

## Passos

1. **Domínio (~R$ 40/ano no registro.br):** sugestões livres em 16/12/2026:
   `finanmais.com.br` (recomendado: curto, igual à marca) ou `meufinanmais.com.br`
   (igual ao web.app). Compra em registro.br com seu CPF.
2. **Resend (plano grátis: 3.000 e-mails/mês, 100/dia; confira em resend.com/pricing):**
   crie a conta, **Domains → Add domain** → `finanmais.com.br`.
3. **DNS:** o Resend mostra 3 ou 4 registros (TXT de SPF e DKIM, MX). Copie
   cada um no painel de DNS do registro.br. Em até algumas horas o domínio fica
   "Verified".
4. **API key:** Resend → **API Keys → Create** (permissão "Sending access").
5. **Render** (serviço controle-financeiro → Environment):
   - `RESEND_API_KEY` = a chave do passo 4
   - `MAIL_FROM` = `Finan+ <nao-responda@finanmais.com.br>`
   - `APP_URL` só se o app mudar de endereço (padrão: `https://meufinanmais.web.app`)
6. Salve. O Render reinicia, o link "Esqueci a senha" aparece no login e o
   resumo semanal também passa a sair com o remetente novo.

## Como funciona (para explicar em entrevista)

- O link leva um código aleatório de 32 bytes. **No banco fica só o hash
  SHA-256**: quem ler um backup não consegue usar o link.
- **Vale 30 minutos e uma vez só.** Pedir de novo apaga o link anterior. A
  troca "reserva" o link numa transação, então dois cliques ao mesmo tempo não
  trocam a senha duas vezes.
- **A resposta é a mesma exista ou não a conta**, e sai antes de procurar a
  conta e mandar o e-mail: nem o texto nem o tempo revelam quem tem cadastro.
- **Limites:** 5 pedidos por rede e 3 por e-mail a cada hora (protege a caixa
  de quem é alvo e o limite diário do Resend); 10 tentativas de troca por rede
  a cada 15 minutos.
- **Trocar a senha derruba todas as sessões** (aumenta o `tokenVersion`).
- O código vai depois do `#` no link: o navegador não manda essa parte ao
  servidor, então ela não aparece em log. A tela lê e apaga da barra de endereço.
- A senha nova passa pela mesma regra do cadastro, inclusive a checagem de
  senha vazada.
