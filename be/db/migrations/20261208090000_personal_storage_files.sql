-- Allow personal uploads (e.g. user QR) without a group.

ALTER TABLE "storage_files" DROP CONSTRAINT IF EXISTS "fk_storage_files_group";
ALTER TABLE "storage_files" ALTER COLUMN "group_id" DROP NOT NULL;
ALTER TABLE "storage_files"
  ADD CONSTRAINT "fk_storage_files_group"
  FOREIGN KEY ("group_id") REFERENCES "groups"("id")
  ON UPDATE CASCADE ON DELETE CASCADE;
