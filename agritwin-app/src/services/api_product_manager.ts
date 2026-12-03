import { authenticatedFetch, getAuth } from '@/services/auth';

const API_URL = process.env.EXPO_PUBLIC_API_URL;

type ProductManagerResponse = {
  is_product_manager?: boolean;
};

const productManagerCache = new Map<string, boolean>();

export function getCachedProductManager(username: string): boolean | undefined {
  return productManagerCache.get(username);
}

export async function refreshProductManager(): Promise<{
  username: string | null;
  isProductManager: boolean;
}> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not defined');
  }

  const auth = await getAuth();
  if (!auth?.token || !auth.username) {
    return { username: null, isProductManager: false };
  }

  const response = await authenticatedFetch(
    `${API_URL.replace(/\/$/, '')}/api/v1/market/is-product-manager`,
    {
      method: 'GET',
      headers: { Accept: 'application/json' },
    },
    auth.token,
  );

  if (!response.ok) {
    throw new Error(
      `Could not check product manager access (${response.status})`,
    );
  }

  const data = (await response.json()) as ProductManagerResponse;
  const isManager = data.is_product_manager === true;
  productManagerCache.set(auth.username, isManager);

  return { username: auth.username, isProductManager: isManager };
}
