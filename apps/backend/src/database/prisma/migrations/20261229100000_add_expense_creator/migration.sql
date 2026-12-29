ALTER TABLE "expenses" ADD COLUMN "createdById" TEXT;

UPDATE "expenses" SET "createdById" = "paidById" WHERE "createdById" IS NULL;

ALTER TABLE "expenses" ALTER COLUMN "createdById" SET NOT NULL;

ALTER TABLE "expenses" ADD CONSTRAINT "expenses_createdById_fkey"
  FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
