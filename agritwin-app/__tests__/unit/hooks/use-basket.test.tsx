import { act, renderHook, waitFor } from '@testing-library/react-native';

import {
  beginBasketCountMutation,
  deleteBasketItem,
  getBasket,
  updateBasketItem,
} from '@/services/api_basket';
import { useBasket } from '@/hooks/use-basket';

jest.mock('@/services/api_basket', () => ({
  beginBasketCountMutation: jest.fn(),
  deleteBasketItem: jest.fn(),
  getBasket: jest.fn(),
  updateBasketItem: jest.fn(),
}));

const basket = {
  items: [
    {
      id: 'row-1',
      product_id: 'tomato',
      product: 'Tomata',
      quantity: 2,
      price_per_kg: 3,
    },
    {
      id: 'row-2',
      product_id: 'potato',
      product: 'Patata',
      quantity: 1.5,
      price_per_kg: 2,
    },
  ],
};

const makeMutation = () => ({ commit: jest.fn(), rollback: jest.fn() });

describe('useBasket', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getBasket as jest.Mock).mockResolvedValue(basket);
    (updateBasketItem as jest.Mock).mockResolvedValue(undefined);
    (deleteBasketItem as jest.Mock).mockResolvedValue(undefined);
    (beginBasketCountMutation as jest.Mock).mockReturnValue(makeMutation());
  });

  it('loads items and calculates total from quantity and unit price', async () => {
    const { result } = renderHook(() => useBasket());

    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.items).toEqual(basket.items);
    expect(result.current.total).toBe(9);
    expect(result.current.error).toBeNull();
  });

  it('totals an item with an offer at its reduced price', async () => {
    (getBasket as jest.Mock).mockResolvedValue({
      items: [{ ...basket.items[0], offer_price_per_kg: '2.40' }],
    });
    const { result } = renderHook(() => useBasket());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.total).toBeCloseTo(4.8);
  });

  it('reports an initial load error and always ends loading', async () => {
    (getBasket as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    const { result } = renderHook(() => useBasket());

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('offline');
    expect(result.current.items).toEqual([]);
  });

  it('refreshes current data and reload toggles refreshing', async () => {
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));

    const refreshed = { items: [basket.items[0]] };
    (getBasket as jest.Mock).mockResolvedValueOnce(refreshed);
    await act(async () => result.current.refresh());
    expect(result.current.items).toEqual(refreshed.items);

    (getBasket as jest.Mock).mockResolvedValueOnce(basket);
    await act(async () => result.current.reload());
    expect(result.current.items).toEqual(basket.items);
    expect(result.current.refreshing).toBe(false);
  });

  it('keeps refresh failures in state and clears refreshing after reload', async () => {
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));

    (getBasket as jest.Mock).mockRejectedValueOnce('network down');
    await act(async () => result.current.refresh());
    expect(result.current.error).toBe('No s’ha pogut carregar el basket');

    (getBasket as jest.Mock).mockRejectedValueOnce(new Error('reload failed'));
    await act(async () => result.current.reload());
    expect(result.current.error).toBe('reload failed');
    expect(result.current.refreshing).toBe(false);
  });

  it('updates a quantity once per item and updates the total', async () => {
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));

    let finishUpdate!: () => void;
    (updateBasketItem as jest.Mock).mockReturnValueOnce(
      new Promise<void>((resolve) => (finishUpdate = resolve)),
    );

    let first!: Promise<void>;
    await act(async () => {
      first = result.current.changeQuantity('tomato', 4);
      await result.current.changeQuantity('tomato', 5);
    });
    expect(updateBasketItem).toHaveBeenCalledTimes(1);
    expect(result.current.updatingItemIds.has('tomato')).toBe(true);

    await act(async () => {
      finishUpdate();
      await first;
    });
    expect(result.current.items[0].quantity).toBe(4);
    expect(result.current.total).toBe(15);
    expect(result.current.updatingItemIds.has('tomato')).toBe(false);
  });

  it('preserves basket data and rethrows quantity update errors', async () => {
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));
    (updateBasketItem as jest.Mock).mockRejectedValueOnce(new Error('failed'));

    await act(async () => {
      await expect(result.current.changeQuantity('tomato', 9)).rejects.toThrow(
        'failed',
      );
    });
    expect(result.current.items).toEqual(basket.items);
    expect(result.current.error).toBe('failed');
    expect(result.current.updatingItemIds.has('tomato')).toBe(false);
  });

  it('removes items and commits the optimistic badge update', async () => {
    const mutation = makeMutation();
    (beginBasketCountMutation as jest.Mock).mockReturnValueOnce(mutation);
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => result.current.removeItem('tomato'));

    expect(beginBasketCountMutation).toHaveBeenCalledWith(-1);
    expect(deleteBasketItem).toHaveBeenCalledWith('tomato');
    expect(mutation.commit).toHaveBeenCalledTimes(1);
    expect(result.current.items).toEqual([basket.items[1]]);
    expect(result.current.total).toBe(3);
  });

  it('rolls back badge state and rethrows removal errors', async () => {
    const mutation = makeMutation();
    (beginBasketCountMutation as jest.Mock).mockReturnValueOnce(mutation);
    (deleteBasketItem as jest.Mock).mockRejectedValueOnce(
      new Error('delete failed'),
    );
    const { result } = renderHook(() => useBasket());
    await waitFor(() => expect(result.current.loading).toBe(false));

    await act(async () => {
      await expect(result.current.removeItem('tomato')).rejects.toThrow(
        'delete failed',
      );
    });
    expect(mutation.rollback).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe('delete failed');
    expect(result.current.items).toEqual(basket.items);
    expect(result.current.updatingItemIds.has('tomato')).toBe(false);
  });
});
