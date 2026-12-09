-- Extra desired-state DDL merged via atlas.hcl composite_schema.
-- Keep declarative (CREATE …), no imperative DROP/ALTER IF EXISTS.

CREATE UNIQUE INDEX idx_users_email_lower ON users (lower(email));
CREATE UNIQUE INDEX idx_users_username_lower ON users (lower(username));

CREATE UNIQUE INDEX idx_group_members_active_user
  ON group_members (group_id, user_id)
  WHERE deleted_at IS NULL;

CREATE INDEX idx_group_members_group_status
  ON group_members (group_id, status)
  WHERE deleted_at IS NULL;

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
