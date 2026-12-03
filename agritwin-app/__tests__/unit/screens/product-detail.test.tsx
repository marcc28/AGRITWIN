import React from 'react';
import {
  act,
  fireEvent,
  render,
  waitFor,
} from '@testing-library/react-native';

import ProductScreen from '../../../src/app/product/[id]';
import { getMarketProduct } from '@/services/api_market';

const mockBack = jest.fn();
let mockId: string | string[] = '1';

jest.mock('@/services/api_market', () => ({
  getMarketProduct: jest.fn(),
}));

jest.mock('@/services/api_basket', () => ({
  addBasketItem: jest.fn(),
  beginBasketCountMutation: jest.fn(() => ({
    commit: jest.fn(),
    rollback: jest.fn(),
  })),
  deleteBasketItem: jest.fn(),
  getBasket: jest.fn().mockResolvedValue({ items: [] }),
}));

jest.mock('@expo/vector-icons', () => ({
  MaterialCommunityIcons: () => null,
}));

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match, name) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return {
    useTranslation: () => ({
      t,
      i18n: { language: 'ca', resolvedLanguage: 'ca' },
    }),
  };
});

jest.mock('expo-router', () => ({
  useRouter: () => ({
    dismissTo: mockBack,
  }),
  useLocalSearchParams: () => ({
    id: mockId,
  }),
  useFocusEffect: (callback: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}));

jest.mock('@/components/checkout-form.native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Text } =
    jest.requireActual<typeof import('react-native')>('react-native');

  return function MockCheckoutForm(props: any) {
    return (
      <Text testID="checkout-form">
        {`${props.productId}-${props.quantity}-${props.disabled}`}
      </Text>
    );
  };
});

const mockProduct = {
  id: 1,
  product: 'Tomata',
  tecnical_name: 'Solanum lycopersicum',
  price: 2.5,
  price_per_kg: 2.5,
  left_units: 10,
  image_url: 'https://example.com/tomata.png',
};

describe('ProductScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockId = '1';
    (getMarketProduct as jest.Mock).mockResolvedValue(mockProduct);
  });

  it('carrega i mostra un producte', async () => {
    const screen = render(<ProductScreen />);

    expect(screen.getByText('Carregant producte…')).toBeTruthy();

    await waitFor(
      () => {
        expect(screen.getByText('Tomata')).toBeTruthy();
      },
      { timeout: 5000 },
    );

    expect(getMarketProduct).toHaveBeenCalledWith('1', 'ca');
    expect(screen.getByText('Solanum lycopersicum')).toBeTruthy();
    expect(screen.getAllByText('2,50 €')).toHaveLength(2);
    expect(screen.getByText('10 kg disponibles')).toBeTruthy();
  });

  it('mostra la imatge del producte', async () => {
    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByLabelText('Imatge de Tomata')).toBeTruthy();
    });
  });

  it('no mostra imatge quan el producte no en té', async () => {
    (getMarketProduct as jest.Mock).mockResolvedValueOnce({
      ...mockProduct,
      image_url: null,
    });

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tomata')).toBeTruthy();
    });

    expect(screen.queryByLabelText('Imatge de Tomata')).toBeNull();
  });

  it('incrementa la quantitat', async () => {
    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tomata')).toBeTruthy();
    });

    fireEvent.press(screen.getByLabelText('Augmentar quantitat'));

    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '1,25',
    );
    expect(screen.getByText('3,13 €')).toBeTruthy();
    expect(screen.getByTestId('checkout-form')).toHaveTextContent(
      '1-1.25-false',
    );
  });

  it('decrementa la quantitat', async () => {
    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tomata')).toBeTruthy();
    });

    fireEvent.press(screen.getByLabelText('Augmentar quantitat'));
    fireEvent.press(screen.getByLabelText('Reduir quantitat'));

    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '1',
    );
    expect(screen.getAllByText('2,50 €')).toHaveLength(2);
  });

  it('no permet baixar de la quantitat mínima', async () => {
    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tomata')).toBeTruthy();
    });

    for (let i = 0; i < 4; i += 1) {
      fireEvent.press(screen.getByLabelText('Reduir quantitat'));
    }

    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '0,01',
    );
  });

  it('no permet superar les unitats disponibles', async () => {
    (getMarketProduct as jest.Mock).mockResolvedValueOnce({
      ...mockProduct,
      left_units: 1,
    });

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Tomata')).toBeTruthy();
    });

    expect(screen.getByLabelText('Augmentar quantitat')).toBeDisabled();
  });

  it('accepta una quantitat manual amb coma decimal dins de les existències', async () => {
    const screen = render(<ProductScreen />);
    await waitFor(() => expect(screen.getByText('Tomata')).toBeTruthy());
    const input = screen.getByLabelText('Quantitat en quilograms');
    fireEvent.changeText(input, '2,50');
    expect(screen.getByTestId('checkout-form')).toHaveTextContent(
      '1-2.5-false',
    );
    fireEvent(input, 'blur');
    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '2,5',
    );
  });

  it('ignora text invàlid i recupera la quantitat en sortir del camp', async () => {
    const screen = render(<ProductScreen />);
    await waitFor(() => expect(screen.getByText('Tomata')).toBeTruthy());
    const input = screen.getByLabelText('Quantitat en quilograms');
    fireEvent.changeText(input, 'abc');
    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '1',
    );
    fireEvent.changeText(input, '0');
    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '0',
    );
    fireEvent(input, 'blur');
    expect(screen.getByLabelText('Quantitat en quilograms').props.value).toBe(
      '1',
    );
  });

  it('mostra el missatge de producte sense estoc', async () => {
    (getMarketProduct as jest.Mock).mockResolvedValueOnce({
      ...mockProduct,
      left_units: 0,
    });

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getAllByText('Sense estoc').length).toBeGreaterThan(0);
    });

    expect(screen.getByText('Actualment no disponible')).toBeTruthy();

    expect(screen.getByTestId('checkout-form')).toHaveTextContent(
      '1-0.01-true',
    );

    expect(screen.getByLabelText('Augmentar quantitat')).toBeDisabled();
  });

  it('mostra un error quan falla la càrrega', async () => {
    (getMarketProduct as jest.Mock).mockRejectedValueOnce(
      new Error('Producte no trobat'),
    );

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Producte no disponible')).toBeTruthy();
      expect(screen.getByText('Producte no trobat')).toBeTruthy();
    });
  });

  it('mostra el missatge per defecte si lerror no és una instància dError', async () => {
    (getMarketProduct as jest.Mock).mockRejectedValueOnce('Error desconegut');

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(
        screen.getByText('No s’han pogut carregar les dades del producte.'),
      ).toBeTruthy();
    });
  });

  it('mostra un error quan no hi ha cap id', async () => {
    mockId = '';

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('No s’ha indicat cap producte.')).toBeTruthy();
    });

    expect(getMarketProduct).not.toHaveBeenCalled();
  });

  it('accepta un id en format array', async () => {
    mockId = ['25', '26'];

    render(<ProductScreen />);

    await waitFor(() => {
      expect(getMarketProduct).toHaveBeenCalledWith('25', 'ca');
    });
  });

  it('torna enrere quan el producte no està disponible', async () => {
    (getMarketProduct as jest.Mock).mockRejectedValueOnce(new Error('Error'));

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(screen.getByText('Producte no disponible')).toBeTruthy();
    });

    fireEvent.press(screen.getByLabelText('Tornar al mercat'));

    expect(mockBack).toHaveBeenCalledWith('/app/market');
  });

  it('mostra el missatge per defecte si el producte és null', async () => {
    (getMarketProduct as jest.Mock).mockResolvedValueOnce(null);

    const screen = render(<ProductScreen />);

    await waitFor(() => {
      expect(
        screen.getByText('No s’han pogut carregar les dades del producte.'),
      ).toBeTruthy();
    });

    fireEvent.press(screen.getByLabelText('Tornar al mercat'));
    expect(mockBack).toHaveBeenCalledWith('/app/market');
  });

  it('ignores a product response after the detail screen unmounts', async () => {
    let resolveProduct: ((value: typeof mockProduct) => void) | undefined;
    (getMarketProduct as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveProduct = resolve;
        }),
    );
    const screen = render(<ProductScreen />);
    screen.unmount();

    await act(async () => resolveProduct?.(mockProduct));

    expect(getMarketProduct).toHaveBeenCalledWith('1', 'ca');
  });
});
