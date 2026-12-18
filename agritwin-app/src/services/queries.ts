import { queryOptions } from '@tanstack/react-query';

import { CACHE_MAX_AGE_MS, queryClient } from './queryClient';

import {
  getDashboard,
  getField,
  getFieldWeather,
  getFields,
  getGardenTasks,
  getMe,
} from './api';
import { getCrops } from './api_crops';
import { getDiagnosisHistory } from './api_diagnosis';
import { getFieldCrops, getFieldZones } from './api_fieldCrops';
import {
  type MarketProduct,
  getMarketProduct,
  getMarketProductsCount,
  getcontentfeed,
} from './api_market';
import { getFieldRecommendations } from './api_recommendations';
import { getAuth } from './auth';
import { queryKeys } from './queryKeys';

export { queryKeys };

const SECOND = 1000;
const MINUTE = 60 * SECOND;

/**
 * Gardens, their zones and the crops planted in them. The user edits them
 * rarely, and a save already marks the cache as old. Ten minutes avoids
 * asking again on every screen while a change still shows up the same day.
 */
export const STEADY_CACHE_MS = 10 * MINUTE;

/**
 * Data that must always be current (sensors, device status, weather alerts,
 * stock) is considered old after a few seconds: every screen that opens it
 * shows the cached copy and asks the server again. The few seconds only
 * avoid asking twice when a prefetch and the screen run back to back.
 */
const ALWAYS_REVALIDATE = 5 * SECOND;

export const NOT_AUTHENTICATED = 'Not authenticated';

async function requireToken(): Promise<string> {
  const auth = await getAuth();
  if (!auth?.token) {
    throw new Error(NOT_AUTHENTICATED);
  }
  return auth.token;
}

// --------------------------------------------------
// USER
// --------------------------------------------------

export const meQuery = () =>
  queryOptions({
    queryKey: queryKeys.me,
    queryFn: getMe,
    staleTime: 5 * MINUTE,
  });

// --------------------------------------------------
// FIELDS
// --------------------------------------------------

export const fieldsQuery = () =>
  queryOptions({
    queryKey: queryKeys.fields,
    queryFn: getFields,
    staleTime: STEADY_CACHE_MS,
  });

/** Field with its devices. Device status changes often: always revalidated. */
export const fieldDetailQuery = (fieldId: number) =>
  queryOptions({
    queryKey: queryKeys.fieldDetail(fieldId),
    queryFn: () => getField(fieldId),
    staleTime: ALWAYS_REVALIDATE,
  });

export const fieldCropsQuery = (fieldId: number) =>
  queryOptions({
    queryKey: queryKeys.fieldCrops(fieldId),
    queryFn: async () =>
      getFieldCrops(0, 100, await requireToken(), { field_id: fieldId }),
    staleTime: STEADY_CACHE_MS,
  });

export const fieldZonesQuery = (fieldId: number) =>
  queryOptions({
    queryKey: queryKeys.fieldZones(fieldId),
    queryFn: async () => getFieldZones(fieldId, await requireToken()),
    staleTime: STEADY_CACHE_MS,
  });

/**
 * How often the sensor screen asks again while the user keeps it open.
 * Ten seconds for the presentation. Change this value to slow it down.
 */
export const SENSOR_REFRESH_MS = 10 * SECOND;

/** Sensor readings: always revalidated so values on screen are current. */
export const dashboardQuery = (fieldId: number) =>
  queryOptions({
    queryKey: queryKeys.dashboard(fieldId),
    queryFn: () => getDashboard(fieldId),
    staleTime: ALWAYS_REVALIDATE,
  });

/**
 * Forecast and weather alerts. Shown from cache instantly, but always asked
 * again to the server so an alert (hail, storm) is never out of date.
 */
export const WEATHER_REFRESH_MS = 10 * MINUTE;

export const weatherQuery = (fieldId: number, lang: string) =>
  queryOptions({
    queryKey: queryKeys.weather(fieldId, lang),
    queryFn: () => getFieldWeather(fieldId, lang),
    staleTime: ALWAYS_REVALIDATE,
    refetchInterval: WEATHER_REFRESH_MS,
  });

/** Tasks and suggestions of the calendar (see hooks/use-garden-tasks). */
export const gardenTasksQuery = (fieldId: number, lang: string) =>
  queryOptions({
    queryKey: queryKeys.tasks(fieldId, lang),
    queryFn: () => getGardenTasks(fieldId, lang),
    staleTime: 30 * SECOND,
  });

/** Photo diagnoses of a garden. A new diagnosis is added to the cache. */
export const diagnosisHistoryQuery = (fieldId: number) =>
  queryOptions({
    queryKey: queryKeys.diagnoses(fieldId),
    queryFn: () => getDiagnosisHistory(fieldId),
    staleTime: 5 * MINUTE,
  });

export const recommendationsQuery = (
  fieldId: number | string,
  language?: string,
  zoneId?: number | string,
) =>
  queryOptions({
    queryKey: queryKeys.recommendations(fieldId, language, zoneId),
    queryFn: async () => {
      const token = await requireToken();
      return zoneId == null
        ? getFieldRecommendations(fieldId, token, language)
        : getFieldRecommendations(fieldId, token, language, zoneId);
    },
    staleTime: 5 * MINUTE,
  });

/** Catalogue of crop types, including names already translated. It barely changes. */
export const cropCatalogQuery = () =>
  queryOptions({
    queryKey: queryKeys.cropCatalog,
    queryFn: async () => getCrops(0, 100, await requireToken()),
    staleTime: CACHE_MAX_AGE_MS,
  });

/** Paginated crop choices share the catalogue invalidation prefix. */
export const cropCatalogPageQuery = (offset: number, limit: number) =>
  queryOptions({
    queryKey: queryKeys.cropCatalogPage(offset, limit),
    queryFn: async () => getCrops(offset, limit, await requireToken()),
    staleTime: CACHE_MAX_AGE_MS,
    initialData: () => {
      const state = queryClient.getQueryState(queryKeys.cropCatalog);
      const catalog = queryClient.getQueryData<
        Awaited<ReturnType<typeof getCrops>>
      >(queryKeys.cropCatalog);
      if (!Array.isArray(catalog) || state?.isInvalidated) return undefined;
      // The preloaded catalogue contains up to 100 rows. Only reuse a slice
      // known to be complete, or its known final (short) page.
      if (catalog.length >= offset + limit || catalog.length < 100)
        return catalog.slice(offset, offset + limit);
      return undefined;
    },
    initialDataUpdatedAt: () =>
      queryClient.getQueryState(queryKeys.cropCatalog)?.dataUpdatedAt,
  });

// --------------------------------------------------
// MARKET
// --------------------------------------------------

const configuredPageSize = Number(process.env.EXPO_PUBLIC_MARKET_PAGE_SIZE);
/** Products per market page (EXPO_PUBLIC_MARKET_PAGE_SIZE, default 5). */
export const MARKET_PAGE_SIZE =
  Number.isInteger(configuredPageSize) && configuredPageSize > 0
    ? configuredPageSize
    : 5;

/** Number of products on sale (for the infinite scroll). */
export const marketCountQuery = () =>
  queryOptions({
    queryKey: queryKeys.marketCount,
    queryFn: getMarketProductsCount,
    staleTime: 5 * MINUTE,
  });

export const marketPageQuery = (
  offset: number,
  limit: number,
  language = 'ca',
) =>
  queryOptions({
    queryKey: queryKeys.marketPage(offset, limit, language),
    queryFn: () => getcontentfeed(offset, limit, language),
    staleTime: 5 * MINUTE,
  });

/** Product detail: price and stock are always revalidated before buying. */
export const marketProductQuery = (id: string, language = 'ca') =>
  queryOptions({
    queryKey: queryKeys.marketProduct(id, language),
    queryFn: () => getMarketProduct(id, language),
    staleTime: ALWAYS_REVALIDATE,
  });

/** A product already downloaded with a market page, if any. */
export function findProductInMarketPages(
  id: string,
  language = 'ca',
): MarketProduct | undefined {
  const pages = queryClient.getQueriesData<MarketProduct[]>({
    queryKey: [...queryKeys.market, 'page'],
  });
  for (const [key, items] of pages) {
    if (key[4] !== language) continue;
    const found = Array.isArray(items)
      ? items.find((item) => String(item.id) === id)
      : undefined;
    if (found) {
      return found;
    }
  }
  return undefined;
}

// --------------------------------------------------
// PREFETCH
// --------------------------------------------------

type AnyQuery = Parameters<typeof queryClient.query>[0];

function fieldQueries(fieldId: number, lang: string) {
  return [
    fieldDetailQuery(fieldId),
    weatherQuery(fieldId, lang),
    fieldCropsQuery(fieldId),
    dashboardQuery(fieldId),
    gardenTasksQuery(fieldId, lang),
  ] as AnyQuery[];
}

function appQueries(language = 'ca') {
  return [
    meQuery(),
    cropCatalogQuery(),
    marketCountQuery(),
    marketPageQuery(0, MARKET_PAGE_SIZE, language),
  ] as AnyQuery[];
}

function prefetch(options: AnyQuery) {
  // Errors are ignored here: the screen shows them when it is opened.
  return queryClient.query(options).then(
    () => undefined,
    () => undefined,
  );
}

/**
 * Loads in the background what the main screens of a garden show, so they
 * are ready before the user opens them. Data still fresh is not asked again.
 */
export function prefetchFieldData(fieldId: number, lang: string) {
  fieldQueries(fieldId, lang).forEach((options) => void prefetch(options));
}

/** Data of the app that does not depend on the garden. */
export function prefetchAppData(language = 'ca') {
  appQueries(language).forEach((options) => void prefetch(options));
}

/** Longest wait on the start-up loading screen (a sleeping server). */
export const STARTUP_PRELOAD_TIMEOUT_MS = 12 * SECOND;

/**
 * Start-up: loads all the data of the app (and of the garden, if one is
 * selected) behind the single loading screen, so afterwards every page
 * opens instantly. It never waits longer than the timeout: whatever is
 * still missing then keeps loading on its page.
 */
export async function preloadAppData(
  fieldId: number | null,
  lang: string,
  timeoutMs = STARTUP_PRELOAD_TIMEOUT_MS,
): Promise<void> {
  const requests = [
    ...appQueries(lang),
    ...(fieldId === null ? [] : fieldQueries(fieldId, lang)),
  ].map(prefetch);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });

  await Promise.race([Promise.all(requests).then(() => undefined), timeout]);
  clearTimeout(timer);
}
