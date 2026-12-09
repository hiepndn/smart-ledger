-- Allow weighted share splits (e.g. one member pays 2 portions).
ALTER TABLE "expenses" DROP CONSTRAINT IF EXISTS "chk_expenses_split_type";
ALTER TABLE "expenses"
  ADD CONSTRAINT "chk_expenses_split_type"
  CHECK (split_type IN ('EQUAL','PERCENT','EXACT','SHARES','CARRY_OVER'));
