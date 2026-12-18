-- Medição de uso (dias ativos e contagem de lançamentos por dia) e lista de espera do Premium.
-- Tabelas novas e vazias: não mexem em nada que já existe.
CREATE TABLE "UsageDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "entries" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "UsageDay_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PremiumWaitlist" (
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PremiumWaitlist_pkey" PRIMARY KEY ("userId")
);

CREATE UNIQUE INDEX "UsageDay_userId_day_key" ON "UsageDay"("userId", "day");
CREATE INDEX "UsageDay_day_idx" ON "UsageDay"("day");

ALTER TABLE "UsageDay" ADD CONSTRAINT "UsageDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PremiumWaitlist" ADD CONSTRAINT "PremiumWaitlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
