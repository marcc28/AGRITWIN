-- Apply before deploying device placement on an existing PostgreSQL database.
-- Safe to run more than once. Existing boards stay unplaced (NULL).

ALTER TABLE devices ADD COLUMN IF NOT EXISTS lat DOUBLE PRECISION;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS lon DOUBLE PRECISION;
