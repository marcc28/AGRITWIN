-- ============================================================
-- AgriTwin
-- Initial migration
-- PostgreSQL (Supabase)
--
-- Issue #79 - Database restructuring
--   * A user can own many fields.
--   * Each field can have many IoT devices.
--   * Telemetry is linked to devices.
--   * Weather data is linked to fields.
--
-- Issue #82 - Review with the professor
--   * users.id (UUID) is the primary key; username is only UNIQUE,
--     so it can be changed. Other tables reference users.id.
--   * devices store more data (brand, serial number, warranty,
--     battery status...).
--   * A single consent document accepted by the user.
-- ============================================================


-- ============================================================
-- USERS
-- ============================================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(255) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- ============================================================
-- USER_PROFILE
-- One profile per user. The profile ID is the user's ID.
-- ============================================================

CREATE TABLE user_profile (
    id UUID PRIMARY KEY,
    name VARCHAR2(255) NOT NULL UNIQUE,
    language VARCHAR(50) NOT NULL DEFAULT 'ca',
    units VARCHAR(50) NOT NULL DEFAULT 'metric',
    notifications_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    weather_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    irrigation_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    theme VARCHAR(50) NOT NULL DEFAULT 'system',

    CONSTRAINT fk_user_profile_user
        FOREIGN KEY (id)
        REFERENCES users(id)
        ON DELETE CASCADE
);


-- ============================================================
-- USER_CONSENTS
-- ============================================================

CREATE TABLE user_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    document_version VARCHAR(50) NOT NULL,
    accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_consents_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE TABLE user_auth_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    provider VARCHAR(50) NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_auth_provider_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,
    CONSTRAINT uq_provider_user
        UNIQUE (provider, provider_user_id)
);

-- Short-lived, one-time handoff tickets used by native Facebook and X login.
CREATE TABLE IF NOT EXISTS social_auth_tickets (
    ticket VARCHAR(128) PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    display_name VARCHAR(255),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_social_auth_tickets_expires_at
    ON social_auth_tickets (expires_at);
-- ============================================================
-- ANUNCES
-- News / announcements feed
-- ============================================================
CREATE TABLE public.anunces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    subtile VARCHAR(255),
    agent VARCHAR(255),
    content TEXT,
    image_url VARCHAR(10000),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================
-- CONTE_MERCAT
-- Market prices
-- ============================================================
CREATE TABLE conte_mercat (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product VARCHAR(255) NOT NULL,
    tecnical_name VARCHAR(255),
    price NUMERIC(10, 2) NOT NULL,
    price_per_kg NUMERIC(10, 2),
    left_units INTEGER NOT NULL DEFAULT 0,
    is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
    image_url VARCHAR(10000),
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL
);


-- Indica quins usuaris poden gestionar els productes.
CREATE TABLE product_managers (
    user_id UUID PRIMARY KEY
        REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Una única cistella per usuari.
CREATE TABLE baskets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE
        REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Productes que conté cada cistella.
CREATE TABLE basket_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    basket_id UUID NOT NULL
        REFERENCES baskets(id) ON DELETE CASCADE,
    product_id UUID NOT NULL
        REFERENCES conte_mercat(id),
    quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
    UNIQUE (basket_id, product_id)
);

CREATE INDEX idx_basket_items_basket_id
    ON basket_items(basket_id);


-- ============================================================
-- FIELDS
-- A user can own multiple fields.
-- ============================================================

CREATE TABLE fields (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY (CACHE 1)
        PRIMARY KEY,

    user_id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    location VARCHAR(255),
    lat DOUBLE PRECISION,
    lon DOUBLE PRECISION,
    field_type VARCHAR(50),
    soil_type VARCHAR(50),
    size_m2 NUMERIC(10, 2),
    boundary JSONB,
    excluded_zones JSONB,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_fields_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    CONSTRAINT chk_fields_lat
        CHECK (lat IS NULL OR lat BETWEEN -90 AND 90),

    CONSTRAINT chk_fields_lon
        CHECK (lon IS NULL OR lon BETWEEN -180 AND 180),

    CONSTRAINT chk_fields_size
        CHECK (size_m2 IS NULL OR size_m2 > 0)
);


-- ============================================================
-- DEVICES
-- The device ID is a hardware identifier, for example
-- 'esp32_sim_01'.
-- ============================================================

CREATE TABLE devices (
    id VARCHAR(255) PRIMARY KEY,
    field_id BIGINT NOT NULL,
    brand VARCHAR(100),
    serial_number VARCHAR(100) UNIQUE,
    warranty_until DATE,
   
    -- Binary battery status:
    --   TRUE  (1) = board on and connected
    --   FALSE (0) = battery empty OR board not connected to the Internet
    -- Measuring the battery percentage would need an extra hardware
    -- module to read the voltage. A board with an empty battery cannot
    -- report FALSE itself: the backend sets it when it stops receiving
    -- telemetry from the board.
    battery_status BOOLEAN NOT NULL DEFAULT FALSE,

    -- TRUE for the device the backend creates for a garden without real
    -- devices, so the garden shows simulated readings. It is deleted, with
    -- its readings, when the first real device is registered.
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_devices_field
        FOREIGN KEY (field_id)
        REFERENCES fields(id)
        ON DELETE CASCADE
);


-- ============================================================
-- TELEMETRY
-- Sensor readings received from IoT devices through MQTT.
-- ============================================================

CREATE TABLE telemetry (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY (CACHE 1)
        PRIMARY KEY,

    device_id VARCHAR(255) NOT NULL,
    timestamp TIMESTAMP NOT NULL,
    air_temperature_c NUMERIC,
    air_humidity_percent NUMERIC,
    soil_moisture_percent NUMERIC,
    light_intensity_lux NUMERIC,

    CONSTRAINT fk_telemetry_device
        FOREIGN KEY (device_id)
        REFERENCES devices(id)
        ON DELETE CASCADE
);


-- ============================================================
-- WEATHER_CACHE
-- One cached forecast per field.
-- ============================================================

CREATE TABLE weather_cache (
    field_id BIGINT PRIMARY KEY,
    forecast_rain_mm NUMERIC,
    forecast_temperature_c NUMERIC,
    timestamp TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    forecast_days JSONB,
    alert_active BOOLEAN NOT NULL DEFAULT FALSE,
    alert_type VARCHAR(50),
    alert_message TEXT,

    CONSTRAINT fk_weather_cache_field
        FOREIGN KEY (field_id)
        REFERENCES fields(id)
        ON DELETE CASCADE
);


-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_user_consents_user_id
    ON user_consents(user_id);

CREATE INDEX idx_fields_user_id
    ON fields(user_id);

CREATE INDEX idx_devices_field_id
    ON devices(field_id);

CREATE INDEX idx_telemetry_device_timestamp
    ON telemetry(device_id, timestamp);


-- ============================================================
-- SEED DATA: ANUNCES
-- ============================================================

INSERT INTO public.anunces
    (title, subtile, agent, content, image_url, created_at)
VALUES
(
    'Oferta de tomàquets',
    'Tomàquets ecològics',
    'AgriTwin',
    'Tomàquets ecològics disponibles a bon preu aquesta setmana, amb diferents formats per a venda directa.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/oferta_tomaquets.jpg',
    '2026-10-06 08:15:32.112543'
),
(
    'Nova línia d''ajudes per a joves agricultors',
    'Política agrària',
    'Departament d''Agricultura',
    'El Departament d''Agricultura anuncia una nova línia d''ajudes directes per a joves agricultors, amb un màxim de 15.000€ per explotació.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/ajudes-joves-agricultors.png',
    '2026-10-06 09:42:18.524697'
),
(
    'Preu de la patata a l''alça',
    'Mercat de la patata',
    'AgriTwin',
    'El preu mitjà de la patata registra un increment durant aquesta setmana a causa de la menor oferta disponible al mercat.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/preu_patata.jpg',
    '2026-10-06 10:27:44.221834'
),
(
    'Campanya de recol·lecció de poma',
    'Fruita de tardor',
    'Cooperativa del Segrià',
    'Comença la campanya de recol·lecció de poma de tardor. Les primeres varietats presenten una bona qualitat i un calibre homogeni.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/collita_poma.jpg',
    '2026-10-06 11:05:19.782341'
),
(
    'Augment de la demanda de productes ecològics',
    'Tendències del mercat',
    'AgriTwin',
    'La demanda de productes agrícoles certificats com a ecològics continua creixent, especialment en fruites i hortalisses de temporada.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/demanda-productes-ecologics.jpg',
    '2026-10-06 11:48:27.345912'
),
(
    'Previsions de pluja per al cap de setmana',
    'Meteorologia agrícola',
    'Servei Meteorològic',
    'Les previsions indiquen precipitacions generalitzades durant el cap de setmana. Es recomana revisar les tasques de recol·lecció previstes.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/previsions-pluja.png',
    '2026-10-06 12:16:53.118472'
),
(
    'Nova oferta de blat',
    'Cereals',
    'Cooperativa Agrària',
    'Disponible una nova partida de blat amb un preu competitiu per a explotacions ramaderes i transformadors locals.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/oferta_blat.png',
    '2026-10-06 12:54:41.672315'
),
(
    'Increment del preu de l''oli d''oliva',
    'Oli d''oliva',
    'Observatori Agroalimentari',
    'Els preus de l''oli d''oliva mantenen una tendència alcista aquesta temporada a causa de la reducció de la producció en diverses zones productores.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/preu-oli-oliva.jpg',
    '2026-10-06 13:21:09.456781'
),
(
    'Disponibles caixes de pebrots',
    'Hortalisses',
    'AgriTwin',
    'Nova partida de pebrots vermells i verds disponible per a venda. Producte fresc procedent de productors locals.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/caixes_pebrots.png',
    '2026-10-06 13:47:35.891234'
),
(
    'Ajuts per a la modernització de regadius',
    'Ajuts agrícoles',
    'Departament d''Agricultura',
    'S''obre una nova convocatòria d''ajuts destinada a la modernització de sistemes de reg i a la reducció del consum d''aigua.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/ajudes-joves-agricultors.png',
    '2026-10-06 14:12:26.337845'
),
(
    'Mercat estable de la ceba',
    'Mercat de l''hortalissa',
    'AgriTwin',
    'Els preus de la ceba es mantenen estables aquesta setmana després de diverses setmanes amb fluctuacions importants.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/mercat-ceba.jpg',
    '2026-10-06 14:39:52.774321'
),
(
    'Nova collita d''ametlles',
    'Fruits secs',
    'Cooperativa del Segrià',
    'Les primeres ametlles de la nova collita ja estan disponibles. Els productors destaquen la bona qualitat del gra i els baixos nivells d''humitat.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/collita-ametlles.jpg',
    '2026-10-06 15:04:18.225634'
),
(
    'Cost del fertilitzant nitrogenat',
    'Costos de producció',
    'AgriTwin',
    'El preu dels fertilitzants nitrogenats registra una lleugera baixada respecte al mes anterior, fet que pot reduir els costos de producció.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/cost-fertilitzant-nitrogenat.webp',
    '2026-10-06 15:28:47.663219'
),
(
    'Recomanacions per a la sembra de tardor',
    'Consells agraris',
    'Servei d''Assessorament Agrari',
    'Els tècnics recomanen preparar els terrenys amb antelació i revisar la humitat del sòl abans d''iniciar les sembres de tardor.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/sembra-tardor.jpg',
    '2026-10-06 15:52:31.448762'
),
(
    'Nova oferta de carbassa',
    'Productes de temporada',
    'AgriTwin',
    'Disponible una nova partida de carbassa de temporada, ideal per a venda directa i distribució a comerços locals.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/oferta-carbassa.jpg',
    '2026-10-06 16:18:05.912347'
),
(
    'La demanda de cereals es manté estable',
    'Mercat de cereals',
    'Observatori Agroalimentari',
    'La demanda de blat i ordi es manté estable durant les darreres setmanes, amb una activitat comercial similar a la de l''any anterior.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/demanda-cereals.jpg',
    '2026-10-06 16:43:29.381526'
),
(
    'Programa de digitalització agrícola',
    'Tecnologia agrícola',
    'AgriTwin',
    'Es presenta un nou programa destinat a facilitar la incorporació d''eines digitals per controlar cultius, costos i rendiment de les explotacions.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/digitalitzacio-agricola.jpg',
    '2026-10-06 17:07:14.672893'
),
(
    'Bones perspectives per a la campanya d''olives',
    'Olivicultura',
    'Cooperativa Agrària',
    'Les primeres estimacions apunten a una campanya d''olives amb bons rendiments en diverses zones productores.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/campanya-olives.png',
    '2026-10-06 17:31:46.225781'
),
(
    'Preu de la fruita de pinyol',
    'Mercat de fruita',
    'AgriTwin',
    'Els preus de la fruita de pinyol es mantenen estables després del final de la temporada d''estiu i l''entrada de nous productes de tardor.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/logo_agritwin.jpg',
    '2026-10-06 18:02:37.519624'
),
(
    'Recomanacions abans de les primeres gelades',
    'Prevenció agrícola',
    'Servei Meteorològic',
    'Es recomana als agricultors revisar els sistemes de protecció dels cultius sensibles davant la possibilitat de temperatures baixes durant les pròximes setmanes.',
    'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/anunces/prevencio-gelades.jpg',
    '2026-10-06 18:34:21.847362'
);


-- ============================================================
-- SEED DATA: CONTE_MERCAT
-- ============================================================


INSERT INTO public.conte_mercat
    (product, tecnical_name, price, price_per_kg, left_units, created_at, image_url)
VALUES
    ('Tomàquet', 'Solanum lycopersicum', 2.50, 2.50, 100, '2026-10-06 08:15:22.191494',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/tomaquet.jpg'),

    ('Patata', 'Solanum tuberosum', 1.35, 1.35, 250, '2026-10-06 08:42:17.381245',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/patata.webp'),

    ('Ceba', 'Allium cepa', 1.20, 1.20, 180, '2026-10-06 09:05:43.572816',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ceba.jpg'),

    ('Poma Golden', 'Malus domestica', 2.10, 2.10, 150, '2026-10-06 09:31:28.814532',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/poma_golden.jpg'),

    ('Pera Conference', 'Pyrus communis', 2.35, 2.35, 120, '2026-10-06 09:57:41.263719',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pera_conference.jpg'),

    ('Pebrot vermell', 'Capsicum annuum', 3.20, 3.20, 85, '2026-10-06 10:24:16.492831',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_vermell.jpg'),

    ('Pebrot verd', 'Capsicum annuum', 2.80, 2.80, 95, '2026-10-06 10:48:53.721654',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_verd.jpg'),

    ('Carbassa', 'Cucurbita maxima', 1.75, 1.75, 140, '2026-10-06 11:16:34.158927',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbassa.jpg'),

    ('Carbassó', 'Cucurbita pepo', 2.15, 2.15, 75, '2026-10-06 11:43:27.641385',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbasso.jpg'),

    ('Enciam', 'Lactuca sativa', 1.10, 4.40, 200, '2026-10-06 12:08:19.375421',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/enciam.jpg'),

    ('Pastanaga', 'Daucus carota', 1.45, 1.45, 175, '2026-10-06 12:34:52.817263',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pastanaga.jpg'),

    ('All', 'Allium sativum', 5.90, 5.90, 60, '2026-10-06 13:02:41.529814',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/all.jpeg'),

    ('Mongeta verda', 'Phaseolus vulgaris', 4.25, 4.25, 70, '2026-10-06 13:27:18.462935',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/mongeta_verda.jpg'),

    ('Blat', 'Triticum aestivum', 0.32, 0.32, 1200, '2026-10-06 13:51:36.781245',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/blat.jpg'),

    ('Ordi', 'Hordeum vulgare', 0.29, 0.29, 950, '2026-10-06 14:18:24.351762',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ordi.jpg'),

    ('Ametlla', 'Prunus dulcis', 7.80, 7.80, 45, '2026-10-06 14:46:17.628391',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ametlla.jpg'),

    ('Oliva', 'Olea europaea', 1.85, 1.85, 320, '2026-10-06 15:13:49.472816',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oliva.jpg'),

    ('Albergínia', 'Solanum melongena', 2.65, 2.65, 65, '2026-10-06 15:42:31.815294',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/alberginia.jpg'),

    ('Coliflor', 'Brassica oleracea var. botrytis', 2.40, 2.40, 90, '2026-10-06 16:11:26.394728',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/coliflor.jpg'),

    ('Bròquil', 'Brassica oleracea var. italica', 2.75, 2.75, 80, '2026-10-06 16:38:54.721635',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/broquil.jpg');


INSERT INTO public.conte_mercat
    (product, tecnical_name, price, price_per_kg, left_units, created_at, image_url)
VALUES
    ('Fertiberia NPK 12-12-17 SOP blau ADP', 'Abono complejo NPK',
     15.90, 15.90, 65,
     '2026-10-06 16:52:30.721635',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/fertiberia.jpeg'),

    ('Urea 46%', 'Carbamida (CO(NH2)2)', 1.15, 1.15, 500,
     '2026-10-06 17:20:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46.jpg'),

    ('Nitrat amònic càlcic 27%', 'Nitrat amònic amb carbonat de calci', 0.85, 0.85, 600,
     '2026-10-06 17:25:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_amonic_calcic.jpeg'),

    ('Nitrat de calci', 'Nitrat de calci (Ca(NO3)2)', 58.9, 2.36, 250,
     '2026-10-06 17:30:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_calci.jpg'),

    ('Sulfat de potassi', 'Sulfat de potassi (K2SO4)', 1.65, 1.65, 300,
     '2026-10-06 17:35:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sulfat_potassi.jpg'),

    ('Sofre agrícola', 'Sofre elemental (S)', 10.54, 10.54, 150,
     '2026-10-06 17:45:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sofre_agricola.jpg'),

    ('Oxiclorur de coure', 'Oxiclorur de coure (Cu2(OH)3Cl)', 6.90, 6.90, 100,
     '2026-10-06 17:50:00',
     'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure.jpeg');

INSERT INTO product_managers (user_id)
VALUES
    ('1976696b-aa1b-4e25-8bd3-2b9c71e74735'),
    ('484dc9a9-95ac-4281-9993-1cf2fdc76045');

CREATE TABLE public.crops (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    scientific_name VARCHAR(150),
    category VARCHAR(100),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.field_crops (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    field_id BIGINT NOT NULL
        REFERENCES public.fields(id) ON DELETE CASCADE,
    crop_id BIGINT NOT NULL
        REFERENCES public.crops(id),
    planted_at DATE,
    expected_harvest_at DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'planted',
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_field_crop_status
        CHECK (status IN ('planned', 'planted', 'harvested')),
    CONSTRAINT chk_field_crop_dates
        CHECK (
            expected_harvest_at IS NULL
            OR planted_at IS NULL
            OR expected_harvest_at >= planted_at
        )
);


CREATE INDEX idx_field_crops_field_id
    ON public.field_crops(field_id);

CREATE INDEX idx_field_crops_crop_id
    ON public.field_crops(crop_id);


INSERT INTO public.crops (name, scientific_name, category)
VALUES
    ('Tomàquet', 'Solanum lycopersicum', 'Hortalissa'),
    ('Ceba', 'Allium cepa', 'Hortalissa'),
    ('Patata', 'Solanum tuberosum', 'Tubercle'),
    ('Enciam', 'Lactuca sativa', 'Hortalissa'),
    ('Pebrot', 'Capsicum annuum', 'Hortalissa'),
    ('Carbassó', 'Cucurbita pepo', 'Hortalissa'),
    ('Pastanaga', 'Daucus carota', 'Hortalissa'),
    ('Blat', 'Triticum aestivum', 'Cereal'),
    ('Ordi', 'Hordeum vulgare', 'Cereal'),
    ('Poma', 'Malus domestica', 'Fruit')
ON CONFLICT (name) DO NOTHING;


CREATE TABLE public.field_recommendations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    field_id BIGINT NOT NULL
        REFERENCES public.fields(id) ON DELETE CASCADE,

    category VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'info',

    based_on JSONB NOT NULL DEFAULT '{}'::JSONB,

    model VARCHAR(100),
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,

    CONSTRAINT chk_recommendation_severity
        CHECK (severity IN ('info', 'low', 'medium', 'high'))
);

CREATE INDEX idx_recommendations_field_generated
    ON public.field_recommendations(field_id, generated_at DESC);



-- Apply once to existing deployments to support mobile OAuth handoff tickets.
CREATE TABLE IF NOT EXISTS social_auth_tickets (
    ticket VARCHAR(128) PRIMARY KEY,
    provider VARCHAR(50) NOT NULL,
    provider_user_id VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    display_name VARCHAR(255),
    expires_at TIMESTAMP NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_social_auth_tickets_expires_at
    ON social_auth_tickets (expires_at);


CREATE TABLE used_password_reset_tokens (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    jti VARCHAR(36) NOT NULL UNIQUE,
    user_id UUID NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_used_password_reset_tokens_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE
);

CREATE INDEX idx_used_password_reset_tokens_expires_at
ON used_password_reset_tokens(expires_at);


-- ============================================================
-- Issue #106 - Task list for the current garden
-- ============================================================

-- A garden task, or a short notice (kind 'recommendation') the gardener can
-- dismiss or turn into a task.
CREATE TABLE IF NOT EXISTS garden_tasks (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    field_id BIGINT NOT NULL REFERENCES fields (id) ON DELETE CASCADE,
    kind VARCHAR(14) NOT NULL DEFAULT 'task',
    title VARCHAR(200) NOT NULL,
    details TEXT,
    -- English stays in title and details. This holds ca, es and it.
    translations JSONB,
    -- TRUE when the AI wrote this from the simulated device of the garden.
    from_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    due_on DATE,
    source VARCHAR(10) NOT NULL,
    signature VARCHAR(80),
    priority VARCHAR(10) NOT NULL DEFAULT 'medium',
    completion_reason TEXT,
    completed_at TIMESTAMP,
    seen_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_garden_task_source CHECK (source IN ('ai', 'user')),
    CONSTRAINT chk_garden_task_kind CHECK (kind IN ('task', 'recommendation')),
    CONSTRAINT chk_garden_task_priority CHECK (priority IN ('high', 'medium', 'low'))
);

CREATE INDEX IF NOT EXISTS idx_garden_tasks_field_due
    ON garden_tasks (field_id, due_on);

-- An AI task or notice is unique per garden, kind, key and day. Manual tasks are free.
CREATE UNIQUE INDEX IF NOT EXISTS uq_garden_tasks_ai_key_day
    ON garden_tasks (field_id, kind, signature, due_on)
    WHERE source = 'ai';

-- When Gemini last reviewed the tasks of the garden.
ALTER TABLE fields ADD COLUMN IF NOT EXISTS ai_checked_at TIMESTAMP;


-- ============================================================
-- Issue #291 - Photo diagnosis history
-- ============================================================

-- A photo diagnosis of one garden. The photo is not kept, only its description.
CREATE TABLE IF NOT EXISTS plant_diagnoses (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    field_id BIGINT NOT NULL REFERENCES fields (id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    healthy BOOLEAN,
    confidence DOUBLE PRECISION,
    advice TEXT,
    photo_description TEXT,
    water VARCHAR(10) NOT NULL DEFAULT 'unknown',
    light VARCHAR(10) NOT NULL DEFAULT 'unknown',
    harvest VARCHAR(10) NOT NULL DEFAULT 'unknown',
    provider VARCHAR(20) NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_plant_diagnoses_water CHECK (water IN ('lack', 'ok', 'excess', 'unknown')),
    CONSTRAINT chk_plant_diagnoses_light CHECK (light IN ('lack', 'ok', 'excess', 'unknown')),
    CONSTRAINT chk_plant_diagnoses_harvest
        CHECK (harvest IN ('ready', 'not_ready', 'no_fruit', 'unknown'))
);

CREATE INDEX IF NOT EXISTS idx_plant_diagnoses_field_created
    ON plant_diagnoses (field_id, created_at);
