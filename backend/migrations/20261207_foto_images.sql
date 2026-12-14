ALTER TABLE conte_mercat
ADD COLUMN image_urls JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE conte_mercat
SET image_urls = CASE
    WHEN image_url IS NULL OR TRIM(image_url) = ''
        THEN '[]'::jsonb
    ELSE jsonb_build_array(image_url)
END;

ALTER TABLE conte_mercat
DROP COLUMN image_url;


UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sofre_agricola.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sofre_agricola2.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sofre_agricola3.jpg"
]'::jsonb
WHERE product = 'Sofre agrícola'
  AND tecnical_name = 'Sofre elemental (S)';

UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure.jpeg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure2.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure3.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure4.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure5.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oxiclorur_coure6.jpg"
]'::jsonb
WHERE product = 'Oxiclorur de coure'
  AND tecnical_name = 'Oxiclorur de coure (Cu2(OH)3Cl)';

UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sulfat_potassi.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/sulfat_potassi2.jpg"
]'::jsonb
WHERE product = 'Sulfat de potassi'
  AND tecnical_name = 'Sulfat de potassi (K2SO4)';


UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_calci.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_calcic2.jpeg"
]'::jsonb
WHERE product = 'Nitrat de calci'
  AND tecnical_name = 'Nitrat de calci (Ca(NO3)2)';


UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_amonic_calcic.jpeg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrat_amonic_calcic2.jpg"
]'::jsonb
WHERE product = 'Nitrat amònic càlcic 27%'
  AND tecnical_name = 'Nitrat amònic amb carbonat de calci';


UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46_2.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46_3.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46_4.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46_5.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/urea_46_6.jpg"
]'::jsonb
WHERE product = 'Urea 46%'
  AND tecnical_name = 'Carbamida (CO(NH2)2)';

UPDATE conte_mercat
SET image_urls = '[
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrofoska.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrofoska2.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrofoska3.jpg",
    "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/nitrofoska4.jpg"
]'::jsonb
WHERE product = 'Nitrofoska NPK 12-12-17 SOP blau ADP'
  AND tecnical_name = 'Abono complejo NPK';


UPDATE public.conte_mercat
SET image_urls = CASE product

    WHEN 'Tomàquet' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/tomaquet.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/tomaquet2.jpg"
    ]'::jsonb

    WHEN 'Patata' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/patata.webp",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/patata2.jpeg"
    ]'::jsonb

    WHEN 'Ceba' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ceba.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ceba2.jpeg"
    ]'::jsonb

    WHEN 'Poma Golden' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/poma_golden.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/poma_golden2.png"
    ]'::jsonb

    WHEN 'Pera Conference' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pera_conference.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pera_conference2.jpg"
    ]'::jsonb

    WHEN 'Pebrot vermell' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_vermell.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_vermell2.webp"
    ]'::jsonb

    WHEN 'Pebrot verd' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_verd.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pebrot_verd2.jpeg"
    ]'::jsonb

    WHEN 'Carbassa' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbassa.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbassa2.jpg"
    ]'::jsonb

    WHEN 'Carbassó' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbasso.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/carbasso2.jpeg"
    ]'::jsonb

    WHEN 'Enciam' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/enciam.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/enciam2.jpg"
    ]'::jsonb

    WHEN 'Pastanaga' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pastanaga.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/pastanaga2.jpeg"
    ]'::jsonb

    WHEN 'All' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/all.jpeg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/all2.jpg"
    ]'::jsonb

    WHEN 'Mongeta verda' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/mongeta_verda.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/mongeta_verda2.jpeg"
    ]'::jsonb

    WHEN 'Blat' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/blat.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/blat2.jpg"
    ]'::jsonb

    WHEN 'Ordi' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ordi.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ordi2.jpg"
    ]'::jsonb

    WHEN 'Ametlla' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ametlla.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/ametlla2.jpg"
    ]'::jsonb

    WHEN 'Oliva' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oliva.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/oliva2.avif"
    ]'::jsonb

    WHEN 'Albergínia' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/alberginia.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/alberginia2.jpg"
    ]'::jsonb

    WHEN 'Coliflor' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/coliflor.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/coliflor2.jpg"
    ]'::jsonb

    WHEN 'Bròquil' THEN '[
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/broquil.jpg",
        "https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/broquil2.jpeg"
    ]'::jsonb

END
WHERE product IN (
    'Tomàquet',
    'Patata',
    'Ceba',
    'Poma Golden',
    'Pera Conference',
    'Pebrot vermell',
    'Pebrot verd',
    'Carbassa',
    'Carbassó',
    'Enciam',
    'Pastanaga',
    'All',
    'Mongeta verda',
    'Blat',
    'Ordi',
    'Ametlla',
    'Oliva',
    'Albergínia',
    'Coliflor',
    'Bròquil'
);