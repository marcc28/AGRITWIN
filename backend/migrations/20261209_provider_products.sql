-- ============================================================
-- Provider products (#359)
-- ============================================================
-- A provider product has an optional description.
-- created_by already remembers the owner of the product and
-- is_hidden already marks a withdrawn product: a withdrawn
-- product keeps its row and is absent from the market.

ALTER TABLE public.conte_mercat
    ADD COLUMN IF NOT EXISTS description TEXT;

CREATE INDEX IF NOT EXISTS idx_conte_mercat_created_by
    ON public.conte_mercat(created_by);
