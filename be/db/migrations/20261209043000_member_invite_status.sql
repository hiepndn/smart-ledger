-- Pending invites live as group_members.status = PENDING until the user accepts.
ALTER TABLE "group_members" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'ACTIVE';

DO $$ BEGIN
  ALTER TABLE "group_members"
    ADD CONSTRAINT "chk_group_members_status" CHECK (status IN ('ACTIVE', 'PENDING'));
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "idx_group_members_group_status"
  ON "group_members" ("group_id", "status")
  WHERE deleted_at IS NULL;
