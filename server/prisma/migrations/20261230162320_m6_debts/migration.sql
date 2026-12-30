-- CreateEnum
CREATE TYPE "DebtDirection" AS ENUM ('OWED_BY_ME', 'OWED_TO_ME');

-- AlterTable
ALTER TABLE "Account" ADD COLUMN     "creditLimit" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "debtId" TEXT;

-- CreateTable
CREATE TABLE "Debt" (
    "id" TEXT NOT NULL,
    "direction" "DebtDirection" NOT NULL,
    "name" TEXT NOT NULL,
    "counterparty" TEXT,
    "startAmount" DECIMAL(12,2) NOT NULL,
    "startDate" DATE NOT NULL,
    "interestRate" DECIMAL(5,2),
    "minPayment" DECIMAL(12,2),
    "dueDay" INTEGER,
    "archivedAt" TIMESTAMP(3),
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Debt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Debt_userId_idx" ON "Debt"("userId");

-- CreateIndex
CREATE INDEX "Transaction_debtId_idx" ON "Transaction"("debtId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_debtId_fkey" FOREIGN KEY ("debtId") REFERENCES "Debt"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Guard rails the schema can't express
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_startAmount_positive" CHECK ("startAmount" > 0);
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_minPayment_positive" CHECK ("minPayment" IS NULL OR "minPayment" > 0);
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_interestRate_range" CHECK ("interestRate" IS NULL OR ("interestRate" >= 0 AND "interestRate" <= 100));
ALTER TABLE "Debt" ADD CONSTRAINT "Debt_dueDay_range" CHECK ("dueDay" IS NULL OR ("dueDay" BETWEEN 1 AND 31));
ALTER TABLE "Account" ADD CONSTRAINT "Account_creditLimit_positive" CHECK ("creditLimit" IS NULL OR "creditLimit" > 0);
