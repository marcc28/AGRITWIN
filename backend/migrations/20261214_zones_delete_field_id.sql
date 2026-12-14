BEGIN;

-- Eliminar les claus foranes que depenen de field_id
ALTER TABLE public.zone_crops
DROP CONSTRAINT IF EXISTS field_id_fkey;

ALTER TABLE public.zone_crops
DROP CONSTRAINT IF EXISTS zone_crops_field_id_fkey;

ALTER TABLE public.zone_crops
DROP CONSTRAINT IF EXISTS fk_zone_crops_zone_field;

-- Eliminar l'índex
DROP INDEX IF EXISTS public.idx_zone_crops_field_id;

-- Eliminar la columna
ALTER TABLE public.zone_crops
DROP COLUMN IF EXISTS field_id;

COMMIT;


ALTER TABLE public.zone_crops
ADD CONSTRAINT zone_crops_zone_id_fkey
FOREIGN KEY (zone_id)
REFERENCES public.zones (id)
ON DELETE CASCADE;