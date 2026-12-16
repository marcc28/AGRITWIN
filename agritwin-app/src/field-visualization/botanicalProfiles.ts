import type { Crop } from '@/services/api_crops';

export type PlantForm =
  | 'rosette'
  | 'bulb'
  | 'root'
  | 'herb'
  | 'bush'
  | 'vine'
  | 'tree'
  | 'grain'
  | 'legume'
  | 'flower'
  | 'palm'
  | 'cactus';
export type PlantProfile = {
  id: string;
  form: PlantForm;
  height: number;
  spread: number;
  leaf: string;
  produce: string;
  shape: 'round' | 'long' | 'cluster' | 'head' | 'pod' | 'none';
};

// Scientific names and common names identify the same botanical profile.
// Grouped entries share a growth form, with individual dimensions and colors.
type Row = [
  string,
  string,
  number,
  number,
  string,
  string,
  PlantProfile['shape'],
];
const rows: Record<PlantForm, Row[]> = {
  rosette: [
    [
      'Cichorium endivia',
      'endive|endivia',
      0.4,
      0.4,
      '#65984b',
      '#83a05b',
      'head',
    ],
    [
      'Brassica oleracea gemmifera',
      'brussels sprouts|coles de bruselas',
      0.9,
      0.45,
      '#598453',
      '#75a34b',
      'head',
    ],
    [
      'Lactuca sativa',
      'lettuce|lechuga|enciam',
      0.4,
      0.4,
      '#72a94d',
      '#83b85b',
      'head',
    ],
    [
      'Brassica oleracea capitata',
      'cabbage|col|repollo',
      0.5,
      0.5,
      '#588857',
      '#91b779',
      'head',
    ],
    [
      'Spinacia oleracea',
      'spinach|espinaca|espinac',
      0.3,
      0.3,
      '#357642',
      '#719447',
      'none',
    ],
    [
      'Beta vulgaris cicla',
      'chard|acelga|bleda',
      0.65,
      0.4,
      '#478644',
      '#c6ab67',
      'none',
    ],
    [
      'Brassica oleracea italica',
      'broccoli|brocoli|bròquil',
      0.7,
      0.45,
      '#537d50',
      '#44714c',
      'head',
    ],
    [
      'Brassica oleracea botrytis',
      'cauliflower|coliflor',
      0.65,
      0.45,
      '#67975a',
      '#e8dfc0',
      'head',
    ],
    ['Eruca sativa', 'arugula|rucula', 0.3, 0.25, '#528c42', '#eee2b8', 'none'],
  ],
  bulb: [
    [
      'Allium cepa',
      'onion|cebolla|ceba|cipolla',
      0.55,
      0.18,
      '#629956',
      '#d5af79',
      'round',
    ],
    [
      'Allium sativum',
      'garlic|ajo|all',
      0.6,
      0.18,
      '#67935d',
      '#e3d6b7',
      'round',
    ],
    [
      'Allium porrum',
      'leek|puerro|porro',
      0.8,
      0.22,
      '#548955',
      '#c9d3a1',
      'long',
    ],
  ],
  root: [
    [
      'Daucus carota',
      'carrot|zanahoria|pastanaga',
      0.45,
      0.25,
      '#518d42',
      '#d77c30',
      'long',
    ],
    [
      'Beta vulgaris',
      'beet|remolacha|remolatxa',
      0.45,
      0.32,
      '#548340',
      '#9d364a',
      'round',
    ],
    [
      'Raphanus sativus',
      'radish|rabano|rave',
      0.3,
      0.22,
      '#598f44',
      '#c3475c',
      'round',
    ],
    [
      'Brassica rapa',
      'turnip|nabo|nap',
      0.4,
      0.3,
      '#669546',
      '#d7bfd0',
      'round',
    ],
    [
      'Ipomoea batatas',
      'sweet potato|boniato|moniato',
      0.4,
      0.6,
      '#468340',
      '#b97550',
      'none',
    ],
    [
      'Solanum tuberosum',
      'potato|patata|papa|patata',
      0.65,
      0.4,
      '#508441',
      '#b59867',
      'none',
    ],
  ],
  herb: [
    [
      'Ocimum basilicum',
      'basil|albahaca|alfabrega',
      0.5,
      0.3,
      '#45943f',
      '#d6d3ac',
      'none',
    ],
    [
      'Petroselinum crispum',
      'parsley|perejil|julivert',
      0.35,
      0.25,
      '#428840',
      '#789450',
      'none',
    ],
    ['Mentha spicata', 'mint|menta', 0.55, 0.3, '#4e964e', '#b1a2c9', 'none'],
    [
      'Solanum lycopersicum',
      'tomato|tomate|tomaquet',
      1.2,
      0.5,
      '#428241',
      '#d74731',
      'cluster',
    ],
    [
      'Solanum melongena',
      'eggplant|aubergine|berenjena|alberginia',
      0.9,
      0.45,
      '#558447',
      '#634078',
      'long',
    ],
    [
      'Capsicum annuum',
      'pepper|pimiento|pebrot',
      0.8,
      0.35,
      '#478844',
      '#cc4932',
      'long',
    ],
    [
      'Fragaria ananassa',
      'strawberry|fresa|maduixa',
      0.3,
      0.35,
      '#438344',
      '#cf3d39',
      'cluster',
    ],
  ],
  bush: [
    [
      'Vaccinium corymbosum',
      'blueberry|arandano|nabiu',
      1.4,
      0.8,
      '#55834b',
      '#5863a0',
      'cluster',
    ],
    [
      'Rubus idaeus',
      'raspberry|frambuesa|gerda',
      1.7,
      0.8,
      '#568548',
      '#c73c58',
      'cluster',
    ],
    [
      'Coffea arabica',
      'coffee|cafe|cafeer',
      2,
      1,
      '#42804b',
      '#b84232',
      'cluster',
    ],
  ],
  vine: [
    [
      'Vitis vinifera',
      'grape|uva|raim|vid',
      1.7,
      0.8,
      '#57853f',
      '#725083',
      'cluster',
    ],
    [
      'Cucumis sativus',
      'cucumber|pepino|cogombre',
      0.6,
      0.7,
      '#4b8c43',
      '#548746',
      'long',
    ],
    [
      'Cucurbita pepo',
      'pumpkin|calabaza|carbassa|zucchini|calabacin',
      0.5,
      0.9,
      '#4c873d',
      '#df8930',
      'round',
    ],
    [
      'Citrullus lanatus',
      'watermelon|sandia|sindria',
      0.4,
      0.9,
      '#568c45',
      '#65934a',
      'round',
    ],
    ['Cucumis melo', 'melon|melo', 0.45, 0.8, '#568c45', '#d2b778', 'round'],
  ],
  tree: [
    [
      'Olea europaea',
      'olive|olivo|olivera|oliva|aceituna',
      3,
      1.4,
      '#788e70',
      '#788044',
      'round',
    ],
    [
      'Malus domestica',
      'apple|manzana|poma|manzano',
      3,
      1.4,
      '#4f8645',
      '#c74836',
      'round',
    ],
    [
      'Citrus sinensis',
      'orange|naranja|taronja',
      3,
      1.3,
      '#43804a',
      '#e49332',
      'round',
    ],
    [
      'Citrus limon',
      'lemon|limon|llimona',
      2.8,
      1.2,
      '#568649',
      '#e7d34e',
      'long',
    ],
    [
      'Prunus persica',
      'peach|melocoton|pressec',
      3,
      1.3,
      '#518b46',
      '#e39a55',
      'round',
    ],
    [
      'Prunus dulcis',
      'almond|almendra|ametlla',
      3.5,
      1.5,
      '#63874d',
      '#a99566',
      'long',
    ],
    [
      'Prunus avium',
      'cherry|cereza|cirera',
      3.5,
      1.5,
      '#4e8644',
      '#a83238',
      'cluster',
    ],
    ['Pyrus communis', 'pear|pera|peral', 3, 1.3, '#528448', '#b4b84d', 'long'],
    ['Ficus carica', 'fig|higo|figa', 3, 1.5, '#648d47', '#805173', 'round'],
    [
      'Citrus reticulata',
      'mandarin|mandarina',
      2.8,
      1.2,
      '#43804a',
      '#df8730',
      'round',
    ],
  ],
  grain: [
    [
      'Triticum aestivum',
      'wheat|trigo|blat',
      1,
      0.2,
      '#b5a15b',
      '#d6b66b',
      'head',
    ],
    [
      'Hordeum vulgare',
      'barley|cebada|ordi',
      0.9,
      0.2,
      '#ab9b58',
      '#d1b76e',
      'head',
    ],
    [
      'Oryza sativa',
      'rice|arroz|arros',
      1,
      0.25,
      '#80a04f',
      '#c6aa61',
      'cluster',
    ],
    [
      'Zea mays',
      'corn|maize|maiz|blat de moro',
      2.1,
      0.7,
      '#568d3e',
      '#d8b558',
      'long',
    ],
    [
      'Avena sativa',
      'oat|avena|civada',
      1.1,
      0.25,
      '#839c50',
      '#c2ad6c',
      'cluster',
    ],
    [
      'Sorghum bicolor',
      'sorghum|sorgo|sorgo',
      1.8,
      0.4,
      '#769547',
      '#ab7050',
      'head',
    ],
  ],
  legume: [
    [
      'Phaseolus vulgaris',
      'bean|judia|mongeta|alubia',
      0.8,
      0.4,
      '#478544',
      '#78a64b',
      'pod',
    ],
    [
      'Pisum sativum',
      'pea|guisante|pesol',
      0.9,
      0.4,
      '#589247',
      '#76a84e',
      'pod',
    ],
    ['Glycine max', 'soy|soja', 0.8, 0.35, '#4c8b49', '#85a85b', 'pod'],
    [
      'Lens culinaris',
      'lentil|lenteja|llentia',
      0.4,
      0.25,
      '#668b49',
      '#a5aa60',
      'pod',
    ],
    [
      'Cicer arietinum',
      'chickpea|garbanzo|cigró',
      0.55,
      0.3,
      '#668d52',
      '#9fa95e',
      'pod',
    ],
    ['Vicia faba', 'broad bean|haba|fava', 1, 0.4, '#51874b', '#6c9b4b', 'pod'],
  ],
  flower: [
    [
      'Helianthus annuus',
      'sunflower|girasol',
      2.2,
      0.7,
      '#50833e',
      '#e7b73c',
      'head',
    ],
    [
      'Lavandula angustifolia',
      'lavender|lavanda',
      0.7,
      0.4,
      '#819577',
      '#8062a6',
      'head',
    ],
    [
      'Crocus sativus',
      'saffron|azafran|safra',
      0.25,
      0.2,
      '#658946',
      '#9871b5',
      'head',
    ],
  ],
  palm: [
    [
      'Musa acuminata',
      'banana|platano|banano',
      3,
      1.5,
      '#589442',
      '#ddc449',
      'cluster',
    ],
    [
      'Phoenix dactylifera',
      'date palm|datil|palmera',
      5,
      2,
      '#64894d',
      '#b28a42',
      'cluster',
    ],
    [
      'Elaeis guineensis',
      'oil palm|palma aceitera',
      5,
      2,
      '#54843e',
      '#bd6734',
      'cluster',
    ],
  ],
  cactus: [
    [
      'Opuntia ficus-indica',
      'prickly pear|chumbera|figuera de moro',
      1.8,
      1,
      '#64965c',
      '#c78c42',
      'round',
    ],
  ],
};

const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
const lookup = new Map<string, PlantProfile>();
export const plantProfiles: PlantProfile[] = [];
for (const [form, entries] of Object.entries(rows) as [PlantForm, Row[]][]) {
  for (const [id, aliases, height, spread, leaf, produce, shape] of entries) {
    const profile = { id, form, height, spread, leaf, produce, shape };
    plantProfiles.push(profile);
    for (const name of [id, ...aliases.split('|')])
      lookup.set(normalize(name), profile);
  }
}
export function botanicalProfile(
  crop: Pick<Crop, 'name' | 'scientific_name'> | undefined,
): PlantProfile | undefined {
  if (!crop) return undefined;
  const scientific = normalize(crop.scientific_name ?? '');
  const common = normalize(crop.name ?? '');
  const exact =
    lookup.get(scientific) ??
    lookup.get(common) ??
    lookup.get(common.replace(/s$/, ''));
  if (exact) return exact;
  // Match a species before a cultivar suffix.
  return [...lookup.entries()].find(
    ([name]) => scientific.startsWith(name + ' ') && name.includes(' '),
  )?.[1];
}
