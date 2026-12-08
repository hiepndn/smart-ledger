-- Soft-delete for groups (no hard delete from app).
ALTER TABLE "groups" ADD COLUMN "deleted_at" timestamptz NULL;
CREATE INDEX "idx_groups_deleted_at" ON "groups" ("deleted_at");
