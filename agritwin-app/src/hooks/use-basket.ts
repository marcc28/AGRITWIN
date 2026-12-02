
import { useCallback, useEffect, useState } from 'react';

import {
  beginBasketCountMutation,
  type Basket,
  getBasket,
  updateBasketItem,
  deleteBasketItem,
} from '@/services/api_basket';

export function useBasket() {
  const [basket, setBasket] = useState<Basket>({ items: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingItemId, setUpdatingItemId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setError(null);
      const data = await getBasket();
      setBasket(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No s’ha pogut carregar el basket',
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
      try {
        setUpdatingItemId(productId);
        setError(null);

        await updateBasketItem(productId, quantity);
        await refresh();
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'No s’ha pogut modificar la quantitat',
        );
        throw err;
      } finally {
        setUpdatingItemId(null);
      }
    },
    [refresh],
  );

  const removeItem = useCallback(
    async (productId: string) => {
      const basketCountMutation = beginBasketCountMutation(-1);

      try {
        setUpdatingItemId(productId);
        setError(null);

        await deleteBasketItem(productId);
        basketCountMutation.commit();
        await refresh();
      } catch (err) {
        basketCountMutation.rollback();
        setError(
          err instanceof Error
            ? err.message
            : 'No s’ha pogut eliminar el producte',
        );
        throw err;
      } finally {
        setUpdatingItemId(null);
      }
    },
    [refresh],
  );

  const total = basket.items.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.price_per_kg),
    0,
  );

  return {
    basket,
    items: basket.items,
    total,
    loading,
    refreshing,
    error,
    updatingItemId,
    refresh,
    reload,
    changeQuantity,
    removeItem,
  };
}
