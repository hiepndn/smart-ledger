-- User-configurable debt reminder cadence (0 = off).
ALTER TABLE "users" ADD COLUMN "debt_reminder_interval_hours" integer NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "debt_reminder_last_at" timestamptz NULL;
ALTER TABLE "users" ADD CONSTRAINT "chk_users_debt_reminder_interval"
  CHECK (debt_reminder_interval_hours IN (0, 24, 72, 168));
CREATE INDEX "idx_users_debt_reminder_due"
  ON "users" ("debt_reminder_interval_hours", "debt_reminder_last_at")
  WHERE debt_reminder_interval_hours > 0;
