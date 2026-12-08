-- Remove public share-token columns (planV2: chốt tiền chỉ xem trong app).

DROP INDEX IF EXISTS "idx_sessions_share_token";
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "share_token";
ALTER TABLE "sessions" DROP COLUMN IF EXISTS "share_token_revoked_at";
