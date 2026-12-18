-- Perfil personalizado: apelido, dia do pagamento, foto e metas.
-- Só acrescenta: colunas novas com valor padrão e tabelas novas vazias.
-- Quem já usa o app continua igual (payMode MONTH = conta pelo mês, como antes).
ALTER TABLE "User" ADD COLUMN "nickname" TEXT;
ALTER TABLE "User" ADD COLUMN "payMode" TEXT NOT NULL DEFAULT 'MONTH';
ALTER TABLE "User" ADD COLUMN "payDay1" INTEGER;
ALTER TABLE "User" ADD COLUMN "payDay2" INTEGER;
ALTER TABLE "User" ADD COLUMN "payShiftWeekend" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE "UserAvatar" (
    "userId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mime" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("userId")
);

CREATE TABLE "Goal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "icon" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "target" DECIMAL(10,2) NOT NULL,
    "deadline" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Goal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "GoalDeposit" (
    "id" TEXT NOT NULL,
    "goalId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "GoalDeposit_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Goal_userId_idx" ON "Goal"("userId");
CREATE INDEX "GoalDeposit_userId_date_idx" ON "GoalDeposit"("userId", "date");
CREATE INDEX "GoalDeposit_goalId_idx" ON "GoalDeposit"("goalId");

ALTER TABLE "UserAvatar" ADD CONSTRAINT "UserAvatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Goal" ADD CONSTRAINT "Goal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoalDeposit" ADD CONSTRAINT "GoalDeposit_goalId_fkey" FOREIGN KEY ("goalId") REFERENCES "Goal"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GoalDeposit" ADD CONSTRAINT "GoalDeposit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
