-- Group discussion messages with @mention member IDs.

CREATE TABLE "group_messages" (
  "id" text,
  "group_id" text NOT NULL,
  "member_id" text NOT NULL,
  "body" text NOT NULL,
  "mentions" jsonb NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY ("id")
);

CREATE INDEX "idx_group_messages_group_created" ON "group_messages" ("group_id", "created_at" DESC);
CREATE INDEX "idx_group_messages_member_id" ON "group_messages" ("member_id");

ALTER TABLE "group_messages"
  ADD CONSTRAINT "fk_group_messages_group"
  FOREIGN KEY ("group_id") REFERENCES "groups"("id")
  ON UPDATE CASCADE ON DELETE CASCADE;

ALTER TABLE "group_messages"
  ADD CONSTRAINT "fk_group_messages_member"
  FOREIGN KEY ("member_id") REFERENCES "group_members"("id")
  ON UPDATE CASCADE ON DELETE RESTRICT;
