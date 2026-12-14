-- Apply before using the product promotions (#368).
-- Safe to run more than once.

-- The only promotion of a product. Removing it keeps the product.
CREATE TABLE IF NOT EXISTS product_promotions (
    product_id UUID PRIMARY KEY REFERENCES conte_mercat (id) ON DELETE CASCADE,
    type VARCHAR(20) NOT NULL,
    starts_on DATE NOT NULL,
    ends_on DATE NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_product_promotions_type
        CHECK (type IN ('two_for_one', 'three_for_one', 'percent_20', 'percent_50')),
    CONSTRAINT chk_product_promotions_dates CHECK (ends_on >= starts_on)
);

-- Only the backend reads and writes promotions.
ALTER TABLE product_promotions ENABLE ROW LEVEL SECURITY;
