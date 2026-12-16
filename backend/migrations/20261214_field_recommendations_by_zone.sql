BEGIN;

ALTER TABLE public.field_recommendations
    ADD COLUMN IF NOT EXISTS zone_id BIGINT;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'fk_recommendations_zone_field'
          AND conrelid = 'public.field_recommendations'::regclass
    ) THEN
        ALTER TABLE public.field_recommendations
            ADD CONSTRAINT fk_recommendations_zone_field
            FOREIGN KEY (zone_id, field_id)
            REFERENCES public.zones (id, field_id)
            ON DELETE CASCADE;
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_recommendations_field_zone_generated
    ON public.field_recommendations (field_id, zone_id, generated_at DESC);

COMMIT;
