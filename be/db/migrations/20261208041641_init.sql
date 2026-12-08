-- SmartSplit baseline schema (GORM models + extra indexes/FKs).
-- Generated from atlas-provider-gorm + db/schema/extra.sql


CREATE TABLE "users" ("id" text,"email" text NOT NULL,"password_hash" text,"google_id" text,"name" text NOT NULL,"avatar_url" text,"bank_bin" text,"account_no" text,"account_name" text,"qr_file_id" text,"email_verified_at" timestamptz,"created_at" timestamptz NOT NULL DEFAULT now(),"updated_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_users_auth" CHECK (password_hash IS NOT NULL OR google_id IS NOT NULL));
CREATE UNIQUE INDEX "idx_users_google_id" ON "users" ("google_id");
CREATE TABLE "audit_logs" ("id" text,"entity" text NOT NULL,"entity_id" text NOT NULL,"actor_id" text NOT NULL,"action" text NOT NULL,"diff" JSONB,"created_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_audit_logs_action" CHECK (action IN ('CREATE','UPDATE','DELETE','REOPEN')));
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" ("created_at");
CREATE INDEX "idx_audit_logs_actor_id" ON "audit_logs" ("actor_id");
CREATE INDEX "idx_audit_logs_entity_id" ON "audit_logs" ("entity_id");
CREATE INDEX "idx_audit_logs_entity" ON "audit_logs" ("entity");
CREATE TABLE "auth_tokens" ("id" text,"user_id" text NOT NULL,"type" text NOT NULL,"token_hash" text NOT NULL,"expires_at" timestamptz NOT NULL,"used_at" timestamptz,"created_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_auth_tokens_type" CHECK (type IN ('EMAIL_VERIFY','PASSWORD_RESET')));
CREATE INDEX "idx_auth_tokens_expires_at" ON "auth_tokens" ("expires_at");
CREATE UNIQUE INDEX "idx_auth_tokens_token_hash" ON "auth_tokens" ("token_hash");
CREATE INDEX "idx_auth_tokens_user_id" ON "auth_tokens" ("user_id");
CREATE TABLE "groups" ("id" text,"name" text NOT NULL,"invite_code" text NOT NULL,"rounding_unit" integer NOT NULL DEFAULT 1000,"created_by_id" text NOT NULL,"created_at" timestamptz NOT NULL DEFAULT now(),"updated_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_groups_rounding_unit" CHECK (rounding_unit > 0));
CREATE INDEX "idx_groups_created_by_id" ON "groups" ("created_by_id");
CREATE UNIQUE INDEX "idx_groups_invite_code" ON "groups" ("invite_code");
CREATE TABLE "sessions" ("id" text,"group_id" text NOT NULL,"title" text NOT NULL,"session_date" timestamptz NOT NULL,"status" text NOT NULL DEFAULT 'OPEN',"optimization_mode" text NOT NULL DEFAULT 'ONE_HUB',"share_token" text NOT NULL,"share_token_revoked_at" timestamptz,"created_at" timestamptz NOT NULL DEFAULT now(),"updated_at" timestamptz NOT NULL DEFAULT now(),"deleted_at" timestamptz,PRIMARY KEY ("id"),CONSTRAINT "chk_sessions_status" CHECK (status IN ('OPEN','SETTLING','ARCHIVED')),CONSTRAINT "chk_sessions_optimization_mode" CHECK (optimization_mode IN ('ONE_HUB','MIN_TX','MAX_ONE_PER_PERSON')));
CREATE INDEX "idx_sessions_deleted_at" ON "sessions" ("deleted_at");
CREATE UNIQUE INDEX "idx_sessions_share_token" ON "sessions" ("share_token");
CREATE INDEX "idx_sessions_group_date" ON "sessions" ("group_id","session_date");
CREATE TABLE "group_members" ("id" text,"group_id" text NOT NULL,"user_id" text,"nickname" text NOT NULL,"role" text NOT NULL DEFAULT 'MEMBER',"override_bank_bin" text,"override_acc_no" text,"override_qr_file_id" text,"created_at" timestamptz NOT NULL DEFAULT now(),"deleted_at" timestamptz,PRIMARY KEY ("id"),CONSTRAINT "chk_group_members_role" CHECK (role IN ('ADMIN','MEMBER')));
CREATE INDEX "idx_group_members_deleted_at" ON "group_members" ("deleted_at");
CREATE INDEX "idx_group_members_user_id" ON "group_members" ("user_id");
CREATE INDEX "idx_group_members_group_id" ON "group_members" ("group_id");
CREATE TABLE "storage_files" ("id" text,"group_id" text NOT NULL,"session_id" text,"uploaded_by_id" text NOT NULL,"folder" text NOT NULL,"category" text NOT NULL,"object_key" text NOT NULL,"mime_type" text NOT NULL,"size_bytes" integer NOT NULL,"created_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_storage_files_size_bytes" CHECK (size_bytes > 0),CONSTRAINT "chk_storage_files_category" CHECK (category IN ('QR','RECEIPT','TRANSFER_PROOF','MISC')),CONSTRAINT "chk_storage_files_folder" CHECK (folder IN ('QR','OTHER')));
CREATE UNIQUE INDEX "idx_storage_files_object_key" ON "storage_files" ("object_key");
CREATE INDEX "idx_storage_files_uploaded_by_id" ON "storage_files" ("uploaded_by_id");
CREATE INDEX "idx_storage_files_session_id" ON "storage_files" ("session_id");
CREATE INDEX "idx_storage_files_group_id" ON "storage_files" ("group_id");
CREATE TABLE "expenses" ("id" text,"session_id" text NOT NULL,"paid_by_member_id" text NOT NULL,"title" text NOT NULL,"amount" bigint NOT NULL,"split_type" text NOT NULL,"receipt_file_id" text,"created_at" timestamptz NOT NULL DEFAULT now(),"updated_at" timestamptz NOT NULL DEFAULT now(),"deleted_at" timestamptz,PRIMARY KEY ("id"),CONSTRAINT "chk_expenses_amount" CHECK (amount > 0),CONSTRAINT "chk_expenses_split_type" CHECK (split_type IN ('EQUAL','PERCENT','EXACT','CARRY_OVER')));
CREATE INDEX "idx_expenses_deleted_at" ON "expenses" ("deleted_at");
CREATE INDEX "idx_expenses_paid_by_member_id" ON "expenses" ("paid_by_member_id");
CREATE INDEX "idx_expenses_session_id" ON "expenses" ("session_id");
CREATE TABLE "expense_splits" ("id" text,"expense_id" text NOT NULL,"member_id" text NOT NULL,"share_value" integer,"owed_amount" bigint NOT NULL,PRIMARY KEY ("id"),CONSTRAINT "chk_expense_splits_owed_amount" CHECK (owed_amount >= 0));
CREATE INDEX "idx_expense_splits_member_id" ON "expense_splits" ("member_id");
CREATE INDEX "idx_expense_splits_expense_id" ON "expense_splits" ("expense_id");
CREATE UNIQUE INDEX "idx_expense_splits_expense_member" ON "expense_splits" ("expense_id","member_id");
CREATE TABLE "notifications" ("id" text,"user_id" text NOT NULL,"type" text NOT NULL,"payload" JSONB NOT NULL,"read_at" timestamptz,"created_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"));
CREATE INDEX "idx_notifications_user_read_created" ON "notifications" ("user_id","read_at","created_at");
CREATE TABLE "push_subscriptions" ("id" text,"user_id" text NOT NULL,"endpoint" text NOT NULL,"p256dh" text NOT NULL,"auth" text NOT NULL,"user_agent" text,"created_at" timestamptz NOT NULL DEFAULT now(),"last_used_at" timestamptz,PRIMARY KEY ("id"));
CREATE UNIQUE INDEX "idx_push_subscriptions_endpoint" ON "push_subscriptions" ("endpoint");
CREATE INDEX "idx_push_subscriptions_user_id" ON "push_subscriptions" ("user_id");
CREATE TABLE "refresh_tokens" ("id" text,"user_id" text NOT NULL,"token_hash" text NOT NULL,"expires_at" timestamptz NOT NULL,"revoked_at" timestamptz,"user_agent" text,"created_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"));
CREATE INDEX "idx_refresh_tokens_expires_at" ON "refresh_tokens" ("expires_at");
CREATE UNIQUE INDEX "idx_refresh_tokens_token_hash" ON "refresh_tokens" ("token_hash");
CREATE INDEX "idx_refresh_tokens_user_id" ON "refresh_tokens" ("user_id");
CREATE TABLE "settlements" ("id" text,"session_id" text NOT NULL,"from_member_id" text NOT NULL,"to_member_id" text NOT NULL,"amount" bigint NOT NULL,"status" text NOT NULL DEFAULT 'PENDING',"proof_file_id" text,"rolled_into_expense_id" text,"confirmed_at" timestamptz,"created_at" timestamptz NOT NULL DEFAULT now(),"updated_at" timestamptz NOT NULL DEFAULT now(),PRIMARY KEY ("id"),CONSTRAINT "chk_settlements_from_to" CHECK (from_member_id <> to_member_id),CONSTRAINT "chk_settlements_amount" CHECK (amount > 0),CONSTRAINT "chk_settlements_status" CHECK (status IN ('PENDING','CONFIRMED','ROLLED_OVER')));
CREATE INDEX "idx_settlements_to_status" ON "settlements" ("to_member_id","status");
CREATE INDEX "idx_settlements_from_member_id" ON "settlements" ("from_member_id");
CREATE INDEX "idx_settlements_session_status" ON "settlements" ("session_id","status");
ALTER TABLE "audit_logs" ADD CONSTRAINT "fk_audit_logs_actor" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auth_tokens" ADD CONSTRAINT "fk_auth_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "groups" ADD CONSTRAINT "fk_groups_created_by" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "sessions" ADD CONSTRAINT "fk_sessions_group" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "group_members" ADD CONSTRAINT "fk_group_members_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "group_members" ADD CONSTRAINT "fk_groups_members" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "storage_files" ADD CONSTRAINT "fk_storage_files_group" FOREIGN KEY ("group_id") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "storage_files" ADD CONSTRAINT "fk_storage_files_session" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "storage_files" ADD CONSTRAINT "fk_storage_files_uploaded_by" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "fk_expenses_paid_by_member" FOREIGN KEY ("paid_by_member_id") REFERENCES "group_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "fk_expenses_receipt_file" FOREIGN KEY ("receipt_file_id") REFERENCES "storage_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "expenses" ADD CONSTRAINT "fk_expenses_session" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "expense_splits" ADD CONSTRAINT "fk_expense_splits_member" FOREIGN KEY ("member_id") REFERENCES "group_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "expense_splits" ADD CONSTRAINT "fk_expenses_splits" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "fk_notifications_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "fk_push_subscriptions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "fk_refresh_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_from_member" FOREIGN KEY ("from_member_id") REFERENCES "group_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_proof_file" FOREIGN KEY ("proof_file_id") REFERENCES "storage_files"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_rolled_into_expense" FOREIGN KEY ("rolled_into_expense_id") REFERENCES "expenses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_session" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "settlements" ADD CONSTRAINT "fk_settlements_to_member" FOREIGN KEY ("to_member_id") REFERENCES "group_members"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Extra: case-insensitive email, partial uniques, circular FKs
-- Extra desired-state DDL merged via atlas.hcl composite_schema.
-- Keep declarative (CREATE …), no imperative DROP/ALTER IF EXISTS.

CREATE UNIQUE INDEX idx_users_email_lower ON users (lower(email));

CREATE UNIQUE INDEX idx_group_members_active_user
  ON group_members (group_id, user_id)
  WHERE deleted_at IS NULL AND user_id IS NOT NULL;

CREATE INDEX idx_expenses_session_active
  ON expenses (session_id)
  WHERE deleted_at IS NULL;

ALTER TABLE users
  ADD CONSTRAINT fk_users_qr_file
  FOREIGN KEY (qr_file_id) REFERENCES storage_files (id)
  ON UPDATE CASCADE ON DELETE SET NULL;

ALTER TABLE group_members
  ADD CONSTRAINT fk_group_members_override_qr_file
  FOREIGN KEY (override_qr_file_id) REFERENCES storage_files (id)
  ON UPDATE CASCADE ON DELETE SET NULL;
