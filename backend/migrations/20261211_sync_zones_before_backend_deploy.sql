-- Run immediately before deploying the zone-aware backend. The old backend can
-- still write to fields.sections, fields.planting_history and field_crops after
-- the expand migration, so reconcile those changes at cutover.
-- Do not run after the new backend has started writing to zones or zone_crops.
BEGIN;

INSERT INTO public.zones (field_id, name, points)
SELECT f.id, item.value->>'name', item.value->'points'
FROM public.fields AS f
CROSS JOIN LATERAL jsonb_array_elements(f.sections) AS item(value)
WHERE item.value ? 'name' AND item.value ? 'points'
ON CONFLICT (field_id, name) DO UPDATE
SET points = EXCLUDED.points;

DELETE FROM public.zones AS z
WHERE NOT z.is_virtual
  AND NOT EXISTS (
      SELECT 1 FROM public.fields AS f
      CROSS JOIN LATERAL jsonb_array_elements(f.sections) AS item(value)
      WHERE f.id = z.field_id AND item.value->>'name' = z.name
  );

INSERT INTO public.zones (field_id, name, points, is_virtual)
SELECT f.id, 'Whole field', COALESCE(f.boundary, '[]'::jsonb), TRUE
FROM public.fields AS f
WHERE NOT EXISTS (SELECT 1 FROM public.zones AS z WHERE z.field_id = f.id)
ON CONFLICT (field_id, name) DO NOTHING;

INSERT INTO public.zones (field_id, name, points, is_virtual)
SELECT fc.field_id, 'Unlocated crop ' || fc.id, '[]'::jsonb, TRUE
FROM public.field_crops AS fc
ON CONFLICT (field_id, name) DO NOTHING;

DELETE FROM public.zones AS z
WHERE z.is_virtual AND z.name LIKE 'Unlocated crop %'
  AND NOT EXISTS (
      SELECT 1 FROM public.field_crops AS fc
      WHERE fc.field_id = z.field_id AND z.name = 'Unlocated crop ' || fc.id
  );

DELETE FROM public.zones AS z
WHERE z.is_virtual AND z.name = 'Whole field'
  AND EXISTS (SELECT 1 FROM public.zones AS drawn
              WHERE drawn.field_id = z.field_id AND NOT drawn.is_virtual)
  AND NOT EXISTS (SELECT 1 FROM public.zone_crops AS zc WHERE zc.zone_id = z.id);

INSERT INTO public.zone_crops
    (field_id, zone_id, crop_id, planted_at, expected_harvest_at, status, notes, created_at)
SELECT fc.field_id, z.id, fc.crop_id, fc.planted_at,
       fc.expected_harvest_at, fc.status, fc.notes, fc.created_at
FROM public.field_crops AS fc
JOIN public.zones AS z
  ON z.field_id = fc.field_id AND z.name = 'Unlocated crop ' || fc.id
ON CONFLICT (zone_id) DO UPDATE SET
    crop_id = EXCLUDED.crop_id,
    planted_at = EXCLUDED.planted_at,
    expected_harvest_at = EXCLUDED.expected_harvest_at,
    status = EXCLUDED.status,
    notes = EXCLUDED.notes;

-- The previous backend owns these legacy records until cutover. Refresh them
-- from the source JSON so removals and edits since the expand phase are kept.
DELETE FROM public.zone_crops AS zc
USING public.zones AS z
WHERE zc.zone_id = z.id
  AND NOT (z.is_virtual AND z.name LIKE 'Unlocated crop %')
  AND zc.crop_id IS NULL;

WITH history AS (
    SELECT z.id AS zone_id,
           jsonb_agg(jsonb_build_object(
               'crop_name', item.value->>'crop',
               'period', item.value->>'period',
               'source', 'legacy'
           )) AS records
    FROM public.zones AS z
    JOIN public.fields AS f ON f.id = z.field_id
    CROSS JOIN LATERAL jsonb_array_elements(f.planting_history) AS item(value)
    WHERE NOT (z.is_virtual AND z.name LIKE 'Unlocated crop %')
      AND ((item.value->>'section') IS NULL OR item.value->>'section' = z.name)
    GROUP BY z.id
)
INSERT INTO public.zone_crops (field_id, zone_id, crop_id, historical_crops)
SELECT z.field_id, h.zone_id, NULL, h.records
FROM history AS h JOIN public.zones AS z ON z.id = h.zone_id
ON CONFLICT (zone_id) DO UPDATE SET historical_crops = EXCLUDED.historical_crops;

COMMIT;
