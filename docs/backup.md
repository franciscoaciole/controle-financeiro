# Cópia do banco (backup)

O Neon grátis só volta o banco até 6 horas atrás. O workflow **Cópia do banco (semanal)**
guarda uma cópia criptografada todo domingo, por 90 dias, nos artefatos do GitHub Actions.

## Ligar (uma vez)

1. No Neon, crie um usuário só de leitura (opcional, mas melhor) e copie o endereço de conexão.
2. No GitHub: Settings > Secrets and variables > Actions > New repository secret:
   - `BACKUP_DATABASE_URL`: o endereço do passo 1.
   - `BACKUP_PASSPHRASE`: uma senha longa. Guarde num gerenciador de senhas: sem ela a cópia
     não abre, e o GitHub não mostra o segredo de volta.
3. Actions > Cópia do banco (semanal) > Run workflow, para testar.

## Restaurar

1. Actions > Cópia do banco (semanal) > a execução da data desejada > baixe `banco-...`.
2. Abra a cópia:
   ```
   gpg --decrypt --output finan.dump finan.dump.gpg
   ```
3. Crie um banco vazio no Neon (um branch novo serve) e restaure nele, nunca por cima do de
   produção sem antes conferir:
   ```
   pg_restore --no-owner --no-privileges --dbname "ENDERECO_DO_BANCO_NOVO" finan.dump
   ```
4. Confira os dados e só então aponte o `DATABASE_URL` do Render para o banco restaurado.

Use `pg_restore` da versão 18 (a do Neon), por exemplo `docker run --rm -it postgres:18 ...`.
