-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TransactionType" ADD VALUE 'LEND_OUT';
ALTER TYPE "TransactionType" ADD VALUE 'LEND_BACK';

-- Hand-written: Prisma can't express CHECK constraints in the schema.
-- "type"::text is compared as text because Postgres won't let a migration use
-- a new enum value in the same transaction that adds it.

-- Lending isn't income or spending, so no category or income source, and it
-- always belongs to a debt
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_lending_plain" CHECK (
  "type"::text NOT IN ('LEND_OUT', 'LEND_BACK')
  OR ("categoryId" IS NULL AND "incomeSourceId" IS NULL AND "debtId" IS NOT NULL)
);
