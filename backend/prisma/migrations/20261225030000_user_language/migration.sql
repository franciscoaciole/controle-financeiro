-- Idioma do app (pt, en ou es): o resumo do mês e o resumo semanal por e-mail
-- saem nele. Só acrescenta uma coluna com valor padrão: quem já usa fica no português.
ALTER TABLE "User" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'pt';
