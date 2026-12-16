import { getAuth } from './auth';

export type AccountType = 'client' | 'provider' | 'client_provider';

/** Where a provider lands after login: the market. */
export const PROVIDER_MARKET_ROUTE = '/provider/market';

/** The provider screen with only their own products. */
export const PROVIDER_PRODUCTS_ROUTE = '/provider/products';

/** The product screen a client-provider opens from the client app. */
export const CLIENT_PROVIDER_PRODUCTS_ROUTE = '/market/product_manager';

/**
 * A provider only sells: they do not have gardens, a calendar, a diagnosis
 * or devices, and they cannot buy in the market.
 */
export function isProviderAccount(accountType: string | null | undefined) {
  return accountType === 'provider';
}

/** Routes of the app a provider can open. */
export function isProviderRoute(segments: readonly string[]) {
  const [first, second] = segments;
  if (first === 'provider') return true;
  if (first === 'profile' || first === 'change-password') return true;
  // The product page shows the full card; a provider sees it without buying.
  if (first === 'product') return true;
  // The product form (create and edit) is shared with the client-provider.
  return first === 'market' && (second === 'add-product' || second === 'edit');
}

/** The list of own products to go back to after saving a product. */
export async function ownProductsRoute() {
  const auth = await getAuth();
  return isProviderAccount(auth?.account_type)
    ? PROVIDER_PRODUCTS_ROUTE
    : CLIENT_PROVIDER_PRODUCTS_ROUTE;
}
