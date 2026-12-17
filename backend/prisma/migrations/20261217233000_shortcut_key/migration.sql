-- Chave pessoal do atalho do iPhone (salvar direto). Coluna nova, vazia: não mexe em nada existente.
ALTER TABLE "User" ADD COLUMN "shortcutKey" TEXT;
