import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
  act,
} from '@testing-library/react-native';
import { Linking, Platform } from 'react-native';

import BasketScreen from '@/app/market/basket';
import { useBasket } from '@/hooks/use-basket';
import { createBasketCheckoutSession } from '@/services/api_basket';

const mockRouter = {
  back: jest.fn(),
  canGoBack: jest.fn(() => true),
  replace: jest.fn(),
};
const mockDialogConfirm = jest.fn();
const mockDialogCancel = jest.fn();

jest.mock('@/hooks/use-basket', () => ({
  useBasket: jest.fn(),
}));

jest.mock('@/services/api_basket', () => ({
  createBasketCheckoutSession: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 12, left: 0 }),
}));

jest.mock('@/components/ConfirmDialog', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return function MockConfirmDialog({
    visible,
    title,
    message,
    confirmText,
    cancelText,
    onConfirm,
    onCancel,
  }: {
    visible: boolean;
    title: string;
    message: string;
    confirmText: string;
    cancelText: string;
    onConfirm: () => void;
    onCancel: () => void;
  }) {
    mockDialogConfirm.mockImplementation(onConfirm);
    mockDialogCancel.mockImplementation(onCancel);
    if (!visible) return null;

    return React.createElement(
      View,
      null,
      React.createElement(Text, null, title),
      React.createElement(Text, null, message),
      React.createElement(
        Pressable,
        { accessibilityRole: 'button', onPress: onCancel },
        React.createElement(Text, null, cancelText),
      ),
      React.createElement(
        Pressable,
        { accessibilityRole: 'button', onPress: onConfirm },
        React.createElement(Text, null, confirmText),
      ),
    );
  };
});

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const parts = key.split('.');
    let value = parts.reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string' && key === 'basket.itemCount') {
      const suffix = Number(options?.count) === 1 ? 'one' : 'other';
      value = locale.basket[`itemCount_${suffix}`];
    }
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match: string, name: string) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return {
    useTranslation: () => ({ t, i18n: { language: 'ca' } }),
  };
});

const item = (id: string, product: string, quantity = 2) => ({
  id: `row-${id}`,
  product_id: id,
  product,
  quantity,
  price_per_kg: 3.5,
});

const mockBasketState = {
  items: [item('tomato', 'Tomata'), item('potato', 'Patata', 1)],
  total: 10.5,
  loading: false,
  refreshing: false,
  error: null as string | null,
  updatingItemIds: new Set<string>(),
  reload: jest.fn(),
  changeQuantity: jest.fn(),
  removeItem: jest.fn(),
};

function renderBasket() {
  (useBasket as jest.Mock).mockReturnValue(mockBasketState);
  return render(<BasketScreen />);
}

describe('BasketScreen', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS');

  beforeEach(() => {
    jest.clearAllMocks();
    mockBasketState.items = [
      item('tomato', 'Tomata'),
      item('potato', 'Patata', 1),
    ];
    mockBasketState.total = 10.5;
    mockBasketState.loading = false;
    mockBasketState.refreshing = false;
    mockBasketState.error = null;
    mockBasketState.updatingItemIds = new Set();
    mockRouter.canGoBack.mockReturnValue(true);
    mockBasketState.changeQuantity.mockResolvedValue(undefined);
    mockBasketState.removeItem.mockResolvedValue(undefined);
  });

  afterEach(() => {
    if (originalPlatform)
      Object.defineProperty(Platform, 'OS', originalPlatform);
  });

  it('shows a loading state while the basket is loading', () => {
    mockBasketState.loading = true;
    renderBasket();
    expect(screen.getByText('Carregant el cistell…')).toBeTruthy();
  });

  it('shows the empty basket and disables checkout when there are no items', () => {
    mockBasketState.items = [];
    mockBasketState.total = 0;
    renderBasket();

    expect(screen.getByText('El cistell és buit')).toBeTruthy();
    expect(
      screen.getByLabelText('Comprar-ho tot').props.accessibilityState.disabled,
    ).toBe(true);
  });

  it('renders basket items, quantities, subtotals and the total', () => {
    renderBasket();

    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.getByText('Patata')).toBeTruthy();
    expect(screen.getAllByLabelText('Quantitat en quilograms')).toHaveLength(2);
    expect(screen.getByText('10,50 €')).toBeTruthy();
  });

  it('shows the old and the reduced price of an item with an offer', () => {
    mockBasketState.items = [
      {
        ...item('tomato', 'Tomata'),
        price_per_kg: 5.2,
        offer_price_per_kg: 4.16,
      } as ReturnType<typeof item>,
    ];
    mockBasketState.total = 8.32;
    renderBasket();

    expect(screen.getByText('5,20 €')).toBeTruthy();
    expect(screen.getByText(/4,16 €/)).toBeTruthy();
    expect(screen.getAllByText('8,32 €').length).toBeGreaterThan(0);
  });

  it('updates quantity from the plus control and accepts comma decimals', async () => {
    renderBasket();

    fireEvent.press(screen.getAllByLabelText('Augmentar quantitat')[0]);
    await waitFor(() =>
      expect(mockBasketState.changeQuantity).toHaveBeenCalledWith(
        'tomato',
        2.25,
      ),
    );

    const quantityInput = screen.getAllByLabelText(
      'Quantitat en quilograms',
    )[0];
    fireEvent.changeText(quantityInput, '2,75');
    fireEvent(quantityInput, 'blur');

    await waitFor(() =>
      expect(mockBasketState.changeQuantity).toHaveBeenLastCalledWith(
        'tomato',
        2.75,
      ),
    );
  });

  it('confirms a removal once even if confirmation is pressed twice', async () => {
    let finishRemoval!: () => void;
    mockBasketState.removeItem.mockImplementation(
      () => new Promise<void>((resolve) => (finishRemoval = resolve)),
    );
    renderBasket();

    fireEvent.press(screen.getByLabelText('Eliminar Tomata'));
    expect(screen.getByText('Eliminar producte')).toBeTruthy();

    await act(async () => {
      mockDialogConfirm();
      mockDialogConfirm();
    });

    expect(mockBasketState.removeItem).toHaveBeenCalledTimes(1);
    expect(mockBasketState.removeItem).toHaveBeenCalledWith('tomato');
    await act(async () => finishRemoval());
  });

  it('allows different items to be removed concurrently', async () => {
    mockBasketState.removeItem.mockImplementation(
      () => new Promise<void>(() => {}),
    );
    renderBasket();

    fireEvent.press(screen.getByLabelText('Eliminar Tomata'));
    await act(async () => mockDialogConfirm());

    fireEvent.press(screen.getByLabelText('Eliminar Patata'));
    await act(async () => mockDialogConfirm());

    expect(mockBasketState.removeItem.mock.calls).toEqual([
      ['tomato'],
      ['potato'],
    ]);
  });

  it('opens the returned checkout URL on native platforms', async () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'ios' });
    (createBasketCheckoutSession as jest.Mock).mockResolvedValue(
      'https://checkout.example/session',
    );
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    renderBasket();

    fireEvent.press(screen.getByLabelText('Comprar-ho tot'));

    await waitFor(() =>
      expect(openURL).toHaveBeenCalledWith('https://checkout.example/session'),
    );
    openURL.mockRestore();
  });

  it('shows a checkout error returned by the service', async () => {
    (createBasketCheckoutSession as jest.Mock).mockRejectedValue(
      new Error('Stripe unavailable'),
    );
    renderBasket();

    fireEvent.press(screen.getByLabelText('Comprar-ho tot'));

    await waitFor(() =>
      expect(screen.getByText('Stripe unavailable')).toBeTruthy(),
    );
  });
});
