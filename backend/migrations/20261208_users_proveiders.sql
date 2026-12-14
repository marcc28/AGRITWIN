ALTER TABLE users
ADD COLUMN account_type VARCHAR(20) NOT NULL DEFAULT 'client';

ALTER TABLE users
ADD CONSTRAINT chk_users_account_type
CHECK (
    account_type IN ('client', 'provider', 'client_provider')
);

CREATE TABLE providers (
    user_id UUID PRIMARY KEY,

    tax_id VARCHAR(20) NOT NULL UNIQUE,

    business_name VARCHAR(255) NOT NULL,
    description TEXT,
    phone VARCHAR(30) NOT NULL,
    address TEXT NOT NULL,
    postal_code VARCHAR(10) NOT NULL,
    city VARCHAR(100),
    province VARCHAR(100) NOT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_provider_user
        FOREIGN KEY (user_id)
        REFERENCES public.users(id)
        ON DELETE CASCADE

);

DROP TABLE IF EXISTS public.product_managers;
