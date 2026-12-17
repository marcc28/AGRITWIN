import { queryClient } from './queryClient';
import { queryKeys } from './queryKeys';

/*
 * Called by the API functions right after the server accepts a change.
 * Cached copies touched by the change are marked as old: screens on display
 * reload them at once, the others reload them the next time they open.
 * This keeps the cache from ever showing data the user has just changed.
 */

function refresh(queryKey: readonly unknown[]) {
  void queryClient.invalidateQueries({ queryKey });
}

/** A garden was created, edited or got/lost a device. */
export function invalidateField(fieldId?: number) {
  refresh(queryKeys.fields);
  if (fieldId == null) {
    refresh(['field']);
  } else {
    refresh(queryKeys.field(fieldId));
  }
}

/** A garden was deleted: its cached data is dropped, the list refreshed. */
export function forgetField(fieldId: number) {
  queryClient.removeQueries({ queryKey: queryKeys.field(fieldId) });
  refresh(queryKeys.fields);
}

/** A crop was planted, changed or removed in a garden. */
export function invalidateFieldCrops(fieldId?: number) {
  void queryClient.invalidateQueries({
    predicate: ({ queryKey }) => {
      const isFieldQuery =
        queryKey[0] === 'field' && (fieldId == null || queryKey[1] === fieldId);
      const isCropQuery = isFieldQuery && queryKey[2] === 'crops';
      const isFieldRecommendationQuery =
        isFieldQuery && queryKey[2] === 'recommendations';
      const isZoneRecommendationQuery =
        isFieldQuery &&
        queryKey[2] === 'zone' &&
        queryKey[4] === 'recommendations';

      return (
        isCropQuery || isFieldRecommendationQuery || isZoneRecommendationQuery
      );
    },
  });
}

/** The catalogue of crop types changed, in every language already loaded. */
export function invalidateCropCatalog() {
  refresh(['crops', 'catalog']);
  refresh(['crops', 'suggest']);
  refresh(['crops', 'search']);
}

type Listener = () => void;
const marketListeners = new Set<Listener>();

/**
 * A product was created, edited, withdrawn or published again. The market
 * pages are reloaded, and the products already scrolled in this session are
 * dropped, so a withdrawn product never comes back from the cache.
 */
export function invalidateMarket() {
  refresh(queryKeys.market);
  queryClient.removeQueries({ queryKey: ['market-view'] });
  // Only the first page is kept, to show something at once while it reloads.
  queryClient.removeQueries({
    predicate: ({ queryKey }) =>
      queryKey[0] === 'market' && queryKey[1] === 'page' && queryKey[2] !== 0,
  });
  marketListeners.forEach((listener) => listener());
}

/**
 * Calls `listener` after every change of the market products. The market
 * screen stays mounted behind the other tabs, so it reloads on this signal.
 */
export function subscribeMarketChanges(listener: Listener) {
  marketListeners.add(listener);
  return () => {
    marketListeners.delete(listener);
  };
}
