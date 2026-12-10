-- Default group-level settlement optimization mode ("Mỗi người 1 lệnh").
ALTER TABLE "groups"
  ADD COLUMN "optimization_mode" text NOT NULL DEFAULT 'MAX_ONE_PER_PERSON',
  ADD CONSTRAINT "chk_groups_optimization_mode"
    CHECK (optimization_mode IN ('ONE_HUB', 'MIN_TX', 'MAX_ONE_PER_PERSON'));
