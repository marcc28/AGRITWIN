-- ============================================================
-- Market management and shopping baskets
-- ============================================================

-- Add new columns to the existing market table.
-- created_at and image_url already exist.

ALTER TABLE public.conte_mercat
    ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.users(id) ON DELETE SET NULL;


-- ============================================================
-- PRODUCT_MANAGERS
-- Users allowed to manage market products.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.product_managers (
    user_id UUID PRIMARY KEY
        REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- BASKETS
-- One basket per user.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.baskets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- BASKET_ITEMS
-- Products contained in each basket.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.basket_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    basket_id UUID NOT NULL
        REFERENCES public.baskets(id) ON DELETE CASCADE,
    product_id UUID NOT NULL
        REFERENCES public.conte_mercat(id),
    quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    UNIQUE (basket_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_basket_items_basket_id
    ON public.basket_items(basket_id);

