-- A deleted AI task or notice stays in the table so the next refresh
-- does not write the same one again. The app hides rows with deleted_at.
ALTER TABLE garden_tasks ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;
