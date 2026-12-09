-- New groups default to no share flooring (1 dong = off).
ALTER TABLE "groups"
  ALTER COLUMN "rounding_unit" SET DEFAULT 1;
