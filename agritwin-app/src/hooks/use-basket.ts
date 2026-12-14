import { useCallback, useEffect, useRef, useState } from 'react';

import {
  beginBasketCountMutation,
  type Basket,
  getBasket,
  updateBasketItem,
  deleteBasketItem,
} from '@/services/api_basket';
import { basketItemPrice } from '@/utils/marketPromotion';

export function useBasket() {
  const [basket, setBasket] = useState<Basket>({ items: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingItemIds, setUpdatingItemIds] = useState<Set<string>>(
    new Set(),
  );
  const updatingItemIdsRef = useRef(new Set<string>());

  const setItemUpdating = useCallback(
    (productId: string, updating: boolean) => {
      const next = new Set(updatingItemIdsRef.current);
      if (updating) {
        next.add(productId);
      } else {
        next.delete(productId);
      }
      updatingItemIdsRef.current = next;
      setUpdatingItemIds(next);
    },
    [],
  );

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const data = await getBasket();
      setBasket(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No s’ha pogut carregar el basket',
      );
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        setLoading(true);
        const data = await getBasket();

        if (active) {
          setBasket(data);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : 'No s’ha pogut carregar el basket',
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  const reload = useCallback(async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  }, [refresh]);

  const changeQuantity = useCallback(
    async (productId: string, quantity: number) => {
      if (updatingItemIdsRef.current.has(productId)) return;

      setItemUpdating(productId, true);
      try {
        setError(null);
        await updateBasketItem(productId, quantity);
        setBasket((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.product_id === productId ? { ...item, quantity } : item,
          ),
        }));
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No s’ha pogut modificar la quantitat',
        );
        throw err;
      } finally {
        setItemUpdating(productId, false);
      }
    },
    [setItemUpdating],
  );

  const removeItem = useCallback(
    async (productId: string) => {
      if (updatingItemIdsRef.current.has(productId)) return;

      setItemUpdating(productId, true);
      const basketCountMutation = beginBasketCountMutation(-1);

      try {
        setError(null);

        await deleteBasketItem(productId);
        basketCountMutation.commit();
        setBasket((current) => ({
          ...current,
          items: current.items.filter((item) => item.product_id !== productId),
        }));
      } catch (err) {
        basketCountMutation.rollback();
        setError(
          err instanceof Error
            ? err.message
            : 'No s’ha pogut eliminar el producte',
        );
        throw err;
      } finally {
        setItemUpdating(productId, false);
      }
    },
    [setItemUpdating],
  );

  const total = basket.items.reduce(
    (sum, item) => sum + Number(item.quantity) * basketItemPrice(item),
    0,
  );

  return {
    basket,
    items: basket.items,
    total,
    loading,
    refreshing,
    error,
    updatingItemIds,
    refresh,
    reload,
    changeQuantity,
    removeItem,
  };
}
