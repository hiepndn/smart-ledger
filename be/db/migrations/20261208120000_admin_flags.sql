-- Platform admin flag + optional lock. IF NOT EXISTS so a manual ALTER still applies cleanly.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "is_admin" boolean NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "banned_at" timestamptz NULL;
CREATE INDEX IF NOT EXISTS "idx_users_is_admin" ON "users" ("is_admin") WHERE is_admin = true;
