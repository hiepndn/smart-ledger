-- Add unique username for email/password + generated handle for Google users.

ALTER TABLE "users" ADD COLUMN "username" text;
UPDATE "users" SET "username" = 'user_' || substr("id", 1, 12) WHERE "username" IS NULL OR "username" = '';
ALTER TABLE "users" ALTER COLUMN "username" SET NOT NULL;
CREATE UNIQUE INDEX "idx_users_username_lower" ON "users" (lower("username"));
