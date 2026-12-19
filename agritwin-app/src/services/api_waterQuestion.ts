import { authenticatedFetch, getAuth } from './auth';

// services/api_waterQuestion.ts
// What-if water question of a garden: POST /api/v1/fields/{id}/water-question.

const API_URL = process.env.EXPO_PUBLIC_API_URL;

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

// --------------------------------------------------
// TYPES (same shape as backend/models/water_question.py)
// --------------------------------------------------

export type AnswerLanguage = 'ca' | 'es' | 'en' | 'it';

export type QuestionIntent =
  | 'water_need'
  | 'no_irrigation'
  | 'rain_vs_irrigation'
  | 'fixed_irrigation'
  | 'garden_advice'
  | 'unsupported';

export type SimulationStatus =
  'ok' | 'no_location' | 'no_crop_zone' | 'no_soil_reading';

export type SimulationDay = {
  date: string;
  et0_mm: number;
  rain_mm: number;
  effective_rain_mm: number;
  rain_probability_percent: number | null;
  temperature_max_c: number | null;
  temperature_min_c: number | null;
  irrigation_mm: number;
  etc_mm: number;
  ks: number;
  soil_moisture_percent: number;
  water_stress: boolean;
};

export type ZoneSimulation = {
  zone_id: number;
  zone_name: string;
  is_whole_field: boolean;
  crop_id: number;
  crop_name: string;
  generic_crop_values: boolean;
  area_m2: number | null;
  total_available_water_mm: number;
  readily_available_water_mm: number;
  initial_soil_moisture_percent: number;
  final_soil_moisture_percent: number;
  total_irrigation_mm: number;
  total_irrigation_liters: number | null;
  total_effective_rain_mm: number;
  stress_days: number;
  first_stress_date: string | null;
  days: SimulationDay[];
};

export type SkippedZone = {
  zone_id: number;
  zone_name: string;
  reason: 'no_crop' | 'not_planted';
};

export type WaterSimulation = {
  field_id: number;
  field_name: string;
  status: SimulationStatus;
  simulated_data: boolean;
  soil_type: string;
  scenario: {
    days: number;
    irrigation: 'none' | 'auto' | 'fixed';
    amount_mm: number;
    every_days: number;
    ignore_rain: boolean;
  };
  soil_reading: {
    soil_moisture_percent: number;
    measured_at: string;
    device_count: number;
  } | null;
  forecast_source: string | null;
  forecast_attribution: string | null;
  generated_at: string;
  zones: ZoneSimulation[];
  skipped_zones: SkippedZone[];
};

export type RainComparison = {
  irrigation_with_rain_mm: number;
  irrigation_without_rain_mm: number;
  irrigation_with_rain_liters: number | null;
  irrigation_without_rain_liters: number | null;
  saved_liters: number | null;
  rain_replaces_irrigation: boolean;
};

/** A product of our market that fits the advice. */
export type AdviceProduct = {
  id: string;
  name: string;
  price: number;
  image_url: string | null;
};

/** Extra data of an answer to a garden advice question (#393). */
export type GardenAdvice = {
  topic: 'fertilizer' | 'pests' | 'general';
  /** The suggested product, or every product found when the AI was down. */
  products: AdviceProduct[];
  suggested_product_id: string | null;
};

export type WaterAnswer = {
  question: string;
  language: AnswerLanguage;
  intent: QuestionIntent;
  explanation_source: 'gemini' | 'template';
  explanation: string;
  scenario: WaterSimulation['scenario'] | null;
  simulation: WaterSimulation | null;
  rain_comparison: RainComparison | null;
  /** Only for a garden advice question, answered from the garden data. */
  advice?: GardenAdvice | null;
};

export class WaterQuestionError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const LANGUAGES: AnswerLanguage[] = ['ca', 'es', 'en', 'it'];

/** The answer language for the app language: "es-ES" is "es"; unknown is "en". */
export function answerLanguage(
  appLanguage: string | null | undefined,
): AnswerLanguage {
  const code = (appLanguage ?? '').slice(0, 2).toLowerCase();
  return LANGUAGES.includes(code as AnswerLanguage)
    ? (code as AnswerLanguage)
    : 'en';
}

// --------------------------------------------------
// ASK A QUESTION
// --------------------------------------------------

export async function askWaterQuestion(
  fieldId: number,
  question: string,
  appLanguage: string,
): Promise<WaterAnswer> {
  const auth = await getAuth();

  if (!auth?.token) {
    throw new WaterQuestionError('Not authenticated', 401);
  }

  const response = await authenticatedFetch(
    `${API_URL}/api/v1/fields/${encodeURIComponent(fieldId)}/water-question`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${auth.token}`,
      },
      body: JSON.stringify({
        question: question.trim(),
        lang: answerLanguage(appLanguage),
      }),
    },
  );

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    throw new WaterQuestionError(detail, response.status);
  }

  return data as WaterAnswer;
}
