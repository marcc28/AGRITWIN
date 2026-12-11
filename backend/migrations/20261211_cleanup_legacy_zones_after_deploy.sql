-- Run only after every old backend instance has stopped and the zone-aware
-- backend has been verified against production data. Keep a database backup.
BEGIN;

DROP TABLE public.field_crops;
ALTER TABLE public.fields DROP COLUMN sections;
ALTER TABLE public.fields DROP COLUMN planting_history;

COMMIT;
