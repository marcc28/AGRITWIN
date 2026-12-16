import { authenticatedFetch, getAuth } from './auth';
import { checkoutReturnUrls } from '@/utils/checkoutReturn';

const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

type BasketCountListener = (count: number) => void;

let cachedBasketCount = 0;
let basketCountRevision = 0;
let pendingBasketCountMutations = 0;
const basketCountListeners = new Set<BasketCountListener>();

function publishBasketCount(count: number) {
  cachedBasketCount = Math.max(0, Math.trunc(count));
  basketCountRevision += 1;
  basketCountListeners.forEach((listener) => listener(cachedBasketCount));
}

export function getCachedBasketCount() {
  return cachedBasketCount;
}

/** Turns a basket error key into the reader's language. Server text is kept. */
export function basketErrorText(
  error: unknown,
  translate: (key: string) => string,
  fallbackKey: string,
): string {
  const raw = error instanceof Error ? error.message : '';
  if (raw.startsWith('basket.') || raw.startsWith('market.')) {
    return translate(raw);
  }
  return raw || translate(fallbackKey);
}

export function subscribeBasketCount(listener: BasketCountListener) {
  basketCountListeners.add(listener);
  return () => {
    basketCountListeners.delete(listener);
  };
}

/** Optimistically updates the app-wide badge and returns commit/rollback actions. */
export function beginBasketCountMutation(delta: number) {
  pendingBasketCountMutations += 1;
  const optimisticCount = Math.max(0, Math.trunc(cachedBasketCount + delta));
  const appliedDelta = optimisticCount - cachedBasketCount;
  publishBasketCount(optimisticCount);

  let completed = false;
  return {
    commit() {
      if (completed) return;
      completed = true;
      pendingBasketCountMutations = Math.max(
        0,
        pendingBasketCountMutations - 1,
      );
      // Invalidate any count request that started while this mutation was pending.
      basketCountRevision += 1;
    },
    rollback() {
      if (completed) return;
      completed = true;
      pendingBasketCountMutations = Math.max(
        0,
        pendingBasketCountMutations - 1,
      );
      publishBasketCount(cachedBasketCount - appliedDelta);
    },
  };
}

export type BasketItem = {
  id: string;
  product_id: string;
  product: string;
  image_urls?: string[];
  image_url?: string | null;
  quantity: number;
  price_per_kg: number;
};

export type Basket = {
  items: BasketItem[];
  total?: number;
};

export async function getBasketCount(): Promise<number> {
  const startingRevision = basketCountRevision;

  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not defined');
  }

  const auth = await getAuth();
  if (!auth?.token) {
    throw new Error('Not authenticated');
  }

  const response = await authenticatedFetch(
    `${API_URL}/api/v1/payments/basket/count`,
    { headers: { Authorization: `Bearer ${auth.token}` } },
  );
  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      typeof data?.detail === 'string'
        ? data.detail
        : 'basket.errors.loadFailed',
    );
  }

  const count = Math.max(0, Math.trunc(Number(data?.count) || 0));
  if (
    startingRevision === basketCountRevision &&
    pendingBasketCountMutations === 0
  ) {
    publishBasketCount(count);
  }

  return count;
}

function errorDetail(data: unknown, fallback: string): string {
  if (
    data &&
    typeof data === 'object' &&
    'detail' in data &&
    typeof data.detail === 'string'
  ) {
    return data.detail;
  }

  return fallback;
}

async function basketRequest(
  path = '',
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
  } = {},
): Promise<unknown> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not defined');
  }
  const auth = await getAuth();

  if (!auth?.token) {
    throw new Error('Not authenticated');
  }

  const method = options.method ?? 'GET';
  const url = `${API_URL}/api/v1/payments/basket${path}`;
  const request: RequestInit = {
    method,
    headers: {
      Authorization: `Bearer ${auth.token}`,
      ...(options.body === undefined
        ? {}
        : { 'Content-Type': 'application/json' }),
    },
    ...(options.body === undefined
      ? {}
      : { body: JSON.stringify(options.body) }),
  };

  let response: Response;
  for (let attempt = 0; ; attempt += 1) {
    try {
      response = await authenticatedFetch(url, request);
      break;
    } catch (error) {
      // Basket reads are safe to retry after a transient browser/network failure.
      if (method !== 'GET' || !(error instanceof TypeError) || attempt >= 3) {
        throw error;
      }

      await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
    }
  }

  if (response.status === 204) {
    return null;
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(errorDetail(data, 'basket.errors.updateFailed'));
  }

  return data;
}

/** POST /api/v1/payments/basket/items */
export async function addBasketItem(
  productId: string,
  quantity = 1.5,
): Promise<unknown> {
  if (!productId) {
    throw new Error('basket.errors.invalidProduct');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('basket.errors.invalidQuantity');
  }

  return basketRequest('/items', {
    method: 'POST',
    body: { productId, quantity },
  });
}

/** Creates a Stripe Checkout session from the authenticated user's basket. */
export async function createBasketCheckoutSession(): Promise<string> {
  if (!API_URL) {
    throw new Error('EXPO_PUBLIC_API_URL is not defined');
  }

  const auth = await getAuth();
  if (!auth?.token) {
    throw new Error('basket.errors.signIn');
  }

  const response = await authenticatedFetch(
    `${API_URL}/api/v1/payments/basket/checkout`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(checkoutReturnUrls()),
    },
    auth.token,
  );
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      errorDetail(
        data,
        'basket.errors.checkoutFailed',
      ),
    );
  }
  if (typeof data?.url !== 'string' || !data.url) {
    throw new Error('basket.errors.noStripeUrl');
  }

  return data.url;
}

/** GET /api/v1/payments/basket */
export async function getBasket(): Promise<Basket> {
  const data = await basketRequest();

  if (Array.isArray(data)) {
    return { items: data as BasketItem[] };
  }

  if (!data || typeof data !== 'object') {
    return { items: [] };
  }

  const basket = data as Partial<Basket>;

  return {
    ...basket,
    items: Array.isArray(basket.items) ? basket.items : [],
  };
}

/** PATCH /api/v1/payments/basket/items/{productId} */
export async function updateBasketItem(
  productId: string,
  quantity: number,
): Promise<unknown> {
  if (!productId) {
    throw new Error('basket.errors.invalidId');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('basket.errors.invalidQuantity');
  }

  return basketRequest(`/items/${encodeURIComponent(productId)}`, {
    method: 'PATCH',
    body: { quantity },
  });
}

/** DELETE /api/v1/payments/basket/items/{productId} */
export async function deleteBasketItem(productId: string): Promise<void> {
  if (!productId) {
    throw new Error('basket.errors.invalidId');
  }

  await basketRequest(`/items/${encodeURIComponent(productId)}`, {
    method: 'DELETE',
  });
}
