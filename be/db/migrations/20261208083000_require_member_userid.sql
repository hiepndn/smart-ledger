-- Require every group member to have a real user account (drop shadow/guest members).

-- Remove dependent rows for guest members, then delete the guests themselves.
WITH guests AS (
  SELECT id FROM "group_members" WHERE "user_id" IS NULL
)
DELETE FROM "expense_splits"
WHERE "member_id" IN (SELECT id FROM guests);

WITH guests AS (
  SELECT id FROM "group_members" WHERE "user_id" IS NULL
)
DELETE FROM "settlements"
WHERE "from_member_id" IN (SELECT id FROM guests)
   OR "to_member_id" IN (SELECT id FROM guests);

WITH guests AS (
  SELECT id FROM "group_members" WHERE "user_id" IS NULL
),
guest_expenses AS (
  SELECT id FROM "expenses" WHERE "paid_by_member_id" IN (SELECT id FROM guests)
)
DELETE FROM "expense_splits"
WHERE "expense_id" IN (SELECT id FROM guest_expenses);

WITH guests AS (
  SELECT id FROM "group_members" WHERE "user_id" IS NULL
)
DELETE FROM "expenses"
WHERE "paid_by_member_id" IN (SELECT id FROM guests);

DELETE FROM "group_members" WHERE "user_id" IS NULL;

ALTER TABLE "group_members" DROP CONSTRAINT IF EXISTS "fk_group_members_user";

ALTER TABLE "group_members" ALTER COLUMN "user_id" SET NOT NULL;

ALTER TABLE "group_members"
  ADD CONSTRAINT "fk_group_members_user"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON UPDATE CASCADE ON DELETE RESTRICT;

DROP INDEX IF EXISTS "idx_group_members_active_user";

CREATE UNIQUE INDEX "idx_group_members_active_user"
  ON "group_members" ("group_id", "user_id")
  WHERE "deleted_at" IS NULL;
