-- New sessions default to each person sending at most one transfer.
ALTER TABLE "sessions"
  ALTER COLUMN "optimization_mode" SET DEFAULT 'MAX_ONE_PER_PERSON';
