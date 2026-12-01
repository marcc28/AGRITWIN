-- Apply before using task translation and the simulated-data label (#260).
-- Safe to run more than once.

-- English stays in title and details. This holds the Catalan, Spanish and
-- Italian texts. A missing language falls back to English.
ALTER TABLE garden_tasks ADD COLUMN IF NOT EXISTS translations JSONB;

-- TRUE when the AI wrote the task or notice from the simulated device.
ALTER TABLE garden_tasks
    ADD COLUMN IF NOT EXISTS from_simulated BOOLEAN NOT NULL DEFAULT FALSE;
