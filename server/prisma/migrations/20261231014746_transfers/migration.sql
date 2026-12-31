-- AlterTable
ALTER TABLE "Transaction" ADD COLUMN     "toAccountId" TEXT;

-- CreateIndex
CREATE INDEX "Transaction_toAccountId_idx" ON "Transaction"("toAccountId");

-- AddForeignKey
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_toAccountId_fkey" FOREIGN KEY ("toAccountId") REFERENCES "Account"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- Hand-written: Prisma can't express CHECK constraints in the schema.

-- A transfer moves money between two different accounts of yours. It isn't
-- income or spending, so it has no category, income source or debt.
ALTER TABLE "Transaction" ADD CONSTRAINT "Transaction_transfer_shape" CHECK (
  CASE WHEN "type" = 'TRANSFER'
    THEN "toAccountId" IS NOT NULL AND "toAccountId" <> "accountId"
      AND "categoryId" IS NULL AND "incomeSourceId" IS NULL AND "debtId" IS NULL
    ELSE "toAccountId" IS NULL
  END
);
