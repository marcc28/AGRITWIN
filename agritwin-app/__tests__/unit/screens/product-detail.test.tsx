import React from 'react';
import { Alert } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import ProductScreen from '@/app/product/[id]';
import { useCachedQuery } from '@/hooks/use-cached-query';
import {
  addBasketItem,
  beginBasketCountMutation,
  deleteBasketItem,
  getBasket,
} from '@/services/api_basket';

const mockRouter = {
  dismissTo: jest.fn(),
};

let mockProductId: string | string[] | undefined = 'tomato';

const mockUseCachedQuery = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: mockProductId }),
}));

jest.mock('@/hooks/use-cached-query', () => ({
  useCachedQuery: (...args: unknown[]) => mockUseCachedQuery(...args),
}));

jest.mock('@/services/queries', () => ({
  marketProductQuery: jest.fn(() => ({
    queryKey: ['market-product'],
    queryFn: jest.fn(),
  })),
  findProductInMarketPages: jest.fn(),
}));

jest.mock('@/services/api_basket', () => ({
  addBasketItem: jest.fn(),
  beginBasketCountMutation: jest.fn(),
  deleteBasketItem: jest.fn(),
  getBasket: jest.fn(),
}));

jest.mock('@/components/checkout-form', () => {
  const React = require('react');
  const { Text } = require('react-native');

  return function MockCheckoutForm(props: {
    productId: string;
    quantity: number;
    disabled: boolean;
  }) {
    return React.createElement(
      Text,
      { testID: 'checkout-form' },
      JSON.stringify(props),
    );
  };
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: {
      language: 'ca',
      resolvedLanguage: 'ca',
    },
  }),
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialCommunityIcons: () => null,
}));

let mockAccountType: string | undefined = 'client';

jest.mock('@/hooks/use-account-type', () => ({
  useAccountType: () => mockAccountType,
}));

const savedProduct = {
  id: 'tomato',
  product: 'Tomata',
  tecnical_name: 'Solanum lycopersicum',
  price: 2.5,
  price_per_kg: 2.25,
  left_units: 8,
  is_hidden: false,
  image_url: null as string | null,
};

const mockMutation = {
  commit: jest.fn(),
  rollback: jest.fn(),
};

const setProduct = (product = savedProduct) => {
  mockUseCachedQuery.mockReturnValue({
    data: product,
    isError: false,
    error: null,
    isPlaceholderData: false,
  });
};

const waitForBasketCheck = async () => {
  await waitFor(() => {
    expect(getBasket).toHaveBeenCalled();
    expect(
      screen.getByRole('button', {
        name: 'market.detail.addToBasket',
      }).props.accessibilityState.disabled,
    ).toBe(false);
  });
};

describe('Market product detail screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();

    mockProductId = 'tomato';
    mockAccountType = 'client';

    setProduct();

    (getBasket as jest.Mock).mockResolvedValue({
      items: [],
    });

    (addBasketItem as jest.Mock).mockResolvedValue(undefined);
    (deleteBasketItem as jest.Mock).mockResolvedValue(undefined);

    (beginBasketCountMutation as jest.Mock).mockReturnValue(mockMutation);
  });

  // --------------------------------------------------
  // Loading and error states
  // --------------------------------------------------

  it('displays the loading state while the product is loading', () => {
    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: false,
      error: null,
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    expect(screen.getByText('market.detail.loading')).toBeTruthy();

    expect(screen.getByText('market.detail.loadingDescription')).toBeTruthy();

    expect(getBasket).not.toHaveBeenCalled();
  });

  it('displays an error when the product ID is missing', () => {
    mockProductId = undefined;

    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: false,
      error: null,
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    expect(screen.getByText('market.detail.missingProductId')).toBeTruthy();

    expect(screen.getByText('market.detail.unavailable')).toBeTruthy();

    expect(getBasket).not.toHaveBeenCalled();
  });

  it('displays the API error when loading the product fails', () => {
    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: true,
      error: new Error('Network error'),
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    expect(screen.getByText('Network error')).toBeTruthy();
  });

  it('displays the fallback error for an unknown API failure', () => {
    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: true,
      error: 'Unexpected failure',
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    expect(screen.getByText('market.detail.loadError')).toBeTruthy();
  });

  it('displays the unavailable screen when no product is returned', () => {
    mockUseCachedQuery.mockReturnValue({
      data: null,
      isError: false,
      error: null,
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    expect(screen.getByText('market.detail.unavailable')).toBeTruthy();
  });

  it('navigates back to the market from the unavailable screen', () => {
    mockProductId = undefined;

    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: false,
      error: null,
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.back',
      }),
    );

    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/app/market');
  });

  // --------------------------------------------------
  // Product rendering
  // --------------------------------------------------

  it('renders the product information correctly', async () => {
    render(<ProductScreen />);

    expect(screen.getByText('Tomata')).toBeTruthy();

    expect(screen.getByText('Solanum lycopersicum')).toBeTruthy();

    expect(screen.getByText('market.detail.price')).toBeTruthy();

    await waitForBasketCheck();
  });

  it('shows the offer of a promotion inside its dates', () => {
    setProduct({
      ...savedProduct,
      promotion: {
        type: 'two_for_one',
        starts_on: '2026-12-10',
        ends_on: '2026-12-20',
        is_active: true,
        offer_price: '2.50',
      },
    } as typeof savedProduct);

    render(<ProductScreen />);

    expect(screen.getByTestId('product-promotion')).toHaveTextContent(
      'market.promotion.offer.two_for_one',
    );
    // 2 for 1 keeps the price per kg.
    expect(screen.getByTestId('product-price')).toHaveTextContent(/2,25/);
    expect(screen.queryByTestId('product-old-price')).toBeNull();
    expect(screen.queryByTestId('product-old-total')).toBeNull();
  });

  it('shows and totals the reduced price per kg of a percent offer', () => {
    setProduct({
      ...savedProduct,
      promotion: {
        type: 'percent_20',
        starts_on: '2026-12-10',
        ends_on: '2026-12-20',
        is_active: true,
        offer_price: '2.00',
        offer_price_per_kg: '1.80',
      },
    } as typeof savedProduct);

    render(<ProductScreen />);

    expect(screen.getByTestId('product-old-price')).toHaveTextContent(/2,25/);
    expect(screen.getByTestId('product-price')).toHaveTextContent(/1,80/);
    expect(screen.getByTestId('product-old-total')).toHaveTextContent(/2,25/);
    expect(screen.getByTestId('product-total')).toHaveTextContent(/1,80/);
  });

  it('hides a promotion outside its dates', () => {
    setProduct({
      ...savedProduct,
      promotion: {
        type: 'percent_20',
        starts_on: '2026-11-01',
        ends_on: '2026-11-30',
        is_active: false,
        offer_price: '2.00',
      },
    } as typeof savedProduct);

    render(<ProductScreen />);

    expect(screen.queryByTestId('product-promotion')).toBeNull();
  });

  it('renders the product image when an image URL exists', () => {
    setProduct({
      ...savedProduct,
      image_url:
        'https://bggnkpfayktjhghlrwlz.supabase.co/storage/v1/object/public/conte-mercat/tomaquet.jpg',
    });

    render(<ProductScreen />);

    expect(screen.getByLabelText('Imatge de Tomata')).toBeTruthy();
  });

  it('does not render a technical name when it is missing', () => {
    setProduct({
      ...savedProduct,
      tecnical_name: '',
    });

    render(<ProductScreen />);

    expect(screen.queryByText('Solanum lycopersicum')).toBeNull();
  });

  it('renders the product description when it exists', () => {
    setProduct({
      ...savedProduct,
      description: 'Collida aquesta setmana',
    } as typeof savedProduct);

    render(<ProductScreen />);

    expect(screen.getByText('market.detail.productDescription')).toBeTruthy();
    expect(screen.getByText('Collida aquesta setmana')).toBeTruthy();
  });

  it('does not render a description section when it is missing', () => {
    render(<ProductScreen />);

    expect(screen.queryByText('market.detail.productDescription')).toBeNull();
  });

  it('shows a provider the full card without the order, basket or payment', () => {
    mockAccountType = 'provider';
    setProduct({
      ...savedProduct,
      description: 'Collida aquesta setmana',
    } as typeof savedProduct);

    render(<ProductScreen />);

    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.getByText('Collida aquesta setmana')).toBeTruthy();
    expect(screen.queryByLabelText('market.detail.quantityInKg')).toBeNull();
    expect(
      screen.queryByRole('button', { name: 'market.detail.addToBasket' }),
    ).toBeNull();
    expect(screen.queryByTestId('checkout-form')).toBeNull();
    expect(getBasket).not.toHaveBeenCalled();
  });

  it('sends a provider back to the provider market', () => {
    mockAccountType = 'provider';
    mockProductId = undefined;
    mockUseCachedQuery.mockReturnValue({
      data: undefined,
      isError: false,
      error: null,
      isPlaceholderData: false,
    });

    render(<ProductScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'market.detail.back' }));

    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/provider/market');
  });

  it('does not read the basket until the account type is known', () => {
    mockAccountType = undefined;

    render(<ProductScreen />);

    expect(getBasket).not.toHaveBeenCalled();
  });

  it('supports an array product ID from the route', () => {
    mockProductId = ['tomato', 'another-id'];

    render(<ProductScreen />);

    expect(mockUseCachedQuery).toHaveBeenCalledWith(
      expect.objectContaining({
        enabled: true,
      }),
    );
  });

  // --------------------------------------------------
  // Quantity and stock
  // --------------------------------------------------

  it('initializes the quantity to one kilogram', async () => {
    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByLabelText('market.detail.quantityInKg').props.value,
      ).toBe('1'),
    );
  });

  it('initializes the quantity to available stock when below one kilogram', async () => {
    setProduct({
      ...savedProduct,
      left_units: 0.5,
    });

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByLabelText('market.detail.quantityInKg').props.value,
      ).toBe('0,5'),
    );
  });

  it('does not initialize the quantity below 0.01 kg', async () => {
    setProduct({
      ...savedProduct,
      left_units: 0,
    });

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByLabelText('market.detail.quantityInKg').props.value,
      ).toBe('0,01'),
    );
  });

  it('increases the quantity by 0.25 kg', async () => {
    render(<ProductScreen />);

    await waitForBasketCheck();

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.increaseQuantity',
      }),
    );

    expect(
      screen.getByLabelText('market.detail.quantityInKg').props.value,
    ).toBe('1,25');
  });

  it('decreases the quantity by 0.25 kg', async () => {
    render(<ProductScreen />);

    await waitForBasketCheck();

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.reduceQuantity',
      }),
    );

    expect(
      screen.getByLabelText('market.detail.quantityInKg').props.value,
    ).toBe('0,75');
  });

  it('does not allow decreasing below 0.01 kg', async () => {
    render(<ProductScreen />);

    const input = screen.getByLabelText('market.detail.quantityInKg');

    fireEvent.changeText(input, '0,01');

    const decreaseButton = screen.getByRole('button', {
      name: 'market.detail.reduceQuantity',
    });

    expect(decreaseButton.props.accessibilityState.disabled).toBe(true);
  });

  it('accepts a valid decimal quantity using a comma', async () => {
    render(<ProductScreen />);

    fireEvent.changeText(
      screen.getByLabelText('market.detail.quantityInKg'),
      '2,5',
    );

    expect(
      screen.getByLabelText('market.detail.quantityInKg').props.value,
    ).toBe('2,5');
  });

  it('rejects invalid quantity characters', async () => {
    render(<ProductScreen />);

    const input = screen.getByLabelText('market.detail.quantityInKg');

    fireEvent.changeText(input, 'invalid');

    expect(input.props.value).toBe('1');
  });

  it('limits the quantity to available stock when the input loses focus', async () => {
    render(<ProductScreen />);

    const input = screen.getByLabelText('market.detail.quantityInKg');

    fireEvent.changeText(input, '30');
    fireEvent(input, 'blur');

    expect(input.props.value).toBe('8');
  });

  it('limits the maximum purchasable quantity to 20 kg', async () => {
    setProduct({
      ...savedProduct,
      left_units: 100,
    });

    render(<ProductScreen />);

    const input = screen.getByLabelText('market.detail.quantityInKg');

    fireEvent.changeText(input, '25');
    fireEvent(input, 'blur');

    expect(input.props.value).toBe('20');
  });

  it('restores the current quantity after invalid input is committed', async () => {
    render(<ProductScreen />);

    const input = screen.getByLabelText('market.detail.quantityInKg');

    fireEvent.changeText(input, '0');
    fireEvent(input, 'blur');

    expect(input.props.value).toBe('1');
  });

  // --------------------------------------------------
  // Out of stock
  // --------------------------------------------------

  it('displays the out-of-stock state', () => {
    setProduct({
      ...savedProduct,
      left_units: 0,
    });

    render(<ProductScreen />);

    expect(screen.getAllByText('market.detail.noStock').length).toBeGreaterThan(
      0,
    );

    expect(screen.getByText('market.detail.unavailableNow')).toBeTruthy();
  });

  it('disables quantity editing when there is no stock', () => {
    setProduct({
      ...savedProduct,
      left_units: 0,
    });

    render(<ProductScreen />);

    expect(
      screen.getByLabelText('market.detail.quantityInKg').props.editable,
    ).toBe(false);
  });

  it('disables adding to the basket when there is no stock', () => {
    setProduct({
      ...savedProduct,
      left_units: 0,
    });

    render(<ProductScreen />);

    expect(
      screen.getByRole('button', {
        name: 'market.detail.addToBasket',
      }).props.accessibilityState.disabled,
    ).toBe(true);
  });

  it('disables checkout when there is no stock', () => {
    setProduct({
      ...savedProduct,
      left_units: 0,
    });

    render(<ProductScreen />);

    const checkout = JSON.parse(
      screen.getByTestId('checkout-form').props.children,
    );

    expect(checkout.disabled).toBe(true);
  });

  // --------------------------------------------------
  // Basket status
  // --------------------------------------------------

  it('checks whether the product is already in the basket', async () => {
    (getBasket as jest.Mock).mockResolvedValue({
      items: [{ product_id: 'tomato' }],
    });

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.removeFromBasket',
        }),
      ).toBeTruthy(),
    );
  });

  it('shows the add-to-basket button when the product is not in the basket', async () => {
    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.addToBasket',
        }),
      ).toBeTruthy(),
    );
  });

  it('handles a basket loading error without crashing', async () => {
    const consoleSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    (getBasket as jest.Mock).mockRejectedValue(new Error('Basket unavailable'));

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.addToBasket',
        }),
      ).toBeTruthy(),
    );

    expect(consoleSpy).toHaveBeenCalled();

    consoleSpy.mockRestore();
  });

  // --------------------------------------------------
  // Adding to basket
  // --------------------------------------------------

  it('adds the selected product and quantity to the basket', async () => {
    render(<ProductScreen />);

    await waitForBasketCheck();

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.addToBasket',
      }),
    );

    await waitFor(() =>
      expect(addBasketItem).toHaveBeenCalledWith('tomato', 1),
    );

    expect(beginBasketCountMutation).toHaveBeenCalledWith(1);
    expect(mockMutation.commit).toHaveBeenCalled();

    expect(Alert.alert).toBeDefined();

    expect(
      screen.getByRole('button', {
        name: 'market.detail.removeFromBasket',
      }),
    ).toBeTruthy();
  });

  it('adds the updated quantity to the basket', async () => {
    render(<ProductScreen />);

    await waitForBasketCheck();

    fireEvent.changeText(
      screen.getByLabelText('market.detail.quantityInKg'),
      '2,5',
    );

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.addToBasket',
      }),
    );

    await waitFor(() =>
      expect(addBasketItem).toHaveBeenCalledWith('tomato', 2.5),
    );
  });

  it('shows an error and rolls back the basket count when adding fails', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    (addBasketItem as jest.Mock).mockRejectedValue(
      new Error('Could not add product'),
    );

    render(<ProductScreen />);

    await waitForBasketCheck();

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.addToBasket',
      }),
    );

    await waitFor(() => expect(mockMutation.rollback).toHaveBeenCalled());

    expect(alertSpy).toHaveBeenCalledWith('Error', 'Could not add product');

    alertSpy.mockRestore();
  });

  // --------------------------------------------------
  // Removing from basket
  // --------------------------------------------------

  it('removes an existing product from the basket', async () => {
    (getBasket as jest.Mock).mockResolvedValue({
      items: [{ product_id: 'tomato' }],
    });

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.removeFromBasket',
        }),
      ).toBeTruthy(),
    );

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.removeFromBasket',
      }),
    );

    await waitFor(() =>
      expect(deleteBasketItem).toHaveBeenCalledWith('tomato'),
    );

    expect(beginBasketCountMutation).toHaveBeenCalledWith(-1);
    expect(mockMutation.commit).toHaveBeenCalled();

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.addToBasket',
        }),
      ).toBeTruthy(),
    );
  });

  it('rolls back the basket count when removing a product fails', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

    (getBasket as jest.Mock).mockResolvedValue({
      items: [{ product_id: 'tomato' }],
    });

    (deleteBasketItem as jest.Mock).mockRejectedValue(
      new Error('Could not remove product'),
    );

    render(<ProductScreen />);

    await waitFor(() =>
      expect(
        screen.getByRole('button', {
          name: 'market.detail.removeFromBasket',
        }),
      ).toBeTruthy(),
    );

    fireEvent.press(
      screen.getByRole('button', {
        name: 'market.detail.removeFromBasket',
      }),
    );

    await waitFor(() => expect(mockMutation.rollback).toHaveBeenCalled());

    expect(alertSpy).toHaveBeenCalledWith('Error', 'Could not remove product');

    alertSpy.mockRestore();
  });

  // --------------------------------------------------
  // Checkout
  // --------------------------------------------------

  it('passes the correct product and quantity to checkout', () => {
    render(<ProductScreen />);

    const checkout = JSON.parse(
      screen.getByTestId('checkout-form').props.children,
    );

    expect(checkout).toEqual({
      productId: 'tomato',
      quantity: 1,
      disabled: false,
    });
  });
});
