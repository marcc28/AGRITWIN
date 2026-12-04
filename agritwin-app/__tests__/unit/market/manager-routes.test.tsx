import React from 'react';
import { Alert } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import ProductManagerScreen from '@/app/market/product_manager';
import LegacyManagerScreen from '@/app/market/edit';
import LegalTermsRoute from '@/app/market/legal_terms';
import {
  deleteMarketProduct,
  getMyMarketProducts,
  getProductManagerStatus,
  updateMarketProduct,
} from '@/services/api_market';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useFocusEffect: (callback: () => void | (() => void)) =>
    jest.requireActual('react').useEffect(callback, [callback]),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

jest.mock('@/services/api_market', () => ({
  getProductManagerStatus: jest.fn(),
  getMyMarketProducts: jest.fn(),
  updateMarketProduct: jest.fn(),
  deleteMarketProduct: jest.fn(),
}));

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match: string, name: string) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return {
    useTranslation: () => ({ t, i18n: { language: 'ca' } }),
  };
});

const products = [
  {
    id: 'tomato',
    product: 'Tomata',
    tecnical_name: 'Solanum lycopersicum',
    price: 2.5,
    price_per_kg: 2.5,
    left_units: 8,
    is_hidden: false,
  },
  {
    id: 'potato',
    product: 'Patata',
    tecnical_name: null,
    price: 1.25,
    price_per_kg: null,
    left_units: 0,
    is_hidden: true,
  },
];

const setAuthorized = () => {
  (getProductManagerStatus as jest.Mock).mockResolvedValue({
    can_manage_products: true,
  });
  (getMyMarketProducts as jest.Mock).mockResolvedValue(products);
};

describe('market product management routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (getProductManagerStatus as jest.Mock).mockResolvedValue({
      can_manage_products: false,
    });
    (getMyMarketProducts as jest.Mock).mockResolvedValue([]);
    (updateMarketProduct as jest.Mock).mockResolvedValue(undefined);
    (deleteMarketProduct as jest.Mock).mockResolvedValue(undefined);
  });

  it.each([
    ['legacy edit route', LegacyManagerScreen],
    ['legal terms route', LegalTermsRoute],
  ])(
    '%s handles restricted access',
    async (_name, Route) => {
      render(<Route />);

      expect(
        await screen.findByText('Accés restringit', {}, { timeout: 10000 }),
      ).toBeTruthy();
      expect(getMyMarketProducts).not.toHaveBeenCalled();
    },
    15000,
  );

  it('lists legacy manager products and opens the edit route', async () => {
    setAuthorized();
    render(<LegacyManagerScreen />);

    await waitFor(() => expect(screen.getByText('Tomata')).toBeTruthy());
    expect(screen.getByText('Públic')).toBeTruthy();
    expect(screen.getByText('Privat')).toBeTruthy();

    fireEvent.press(screen.getAllByText('✎ Editar')[0]);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/market/edit',
      params: { id: 'tomato' },
    });
  });

  it('confirms visibility changes before updating a legacy product', async () => {
    setAuthorized();
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    render(<LegacyManagerScreen />);

    await waitFor(() => expect(screen.getByText('Tomata')).toBeTruthy());
    fireEvent.press(screen.getByText('◉ Amagar'));

    expect(alertSpy).toHaveBeenCalledWith(
      'Amagar producte',
      'Vols amagar "Tomata" del mercat públic?',
      expect.any(Array),
    );
    const actions = alertSpy.mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
    }>;
    actions.find((action) => action.text === 'Amagar')?.onPress?.();

    await waitFor(() =>
      expect(updateMarketProduct).toHaveBeenCalledWith('tomato', {
        is_hidden: true,
      }),
    );
    alertSpy.mockRestore();
  });

  it('shows restricted access in the current product manager screen', async () => {
    render(<ProductManagerScreen />);

    await waitFor(() =>
      expect(screen.getByText('Accés restringit')).toBeTruthy(),
    );
    expect(getMyMarketProducts).not.toHaveBeenCalled();
  });

  it('loads the authorized catalog and lets the manager open product tools', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await waitFor(() =>
      expect(screen.getByText('Centre de gestió')).toBeTruthy(),
    );
    expect(screen.getByText('2')).toBeTruthy();

    fireEvent.press(screen.getByText('Productes'));
    await waitFor(() => expect(screen.getByText('Tomata')).toBeTruthy());
    expect(screen.getByText('Patata')).toBeTruthy();
    expect(getMyMarketProducts).toHaveBeenCalledTimes(1);
  });

  it('opens the legal information section from the manager overview', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await waitFor(() =>
      expect(screen.getByText('Centre de gestió')).toBeTruthy(),
    );
    fireEvent.press(screen.getAllByText('Termes legals')[0]);
    expect(screen.getByText('Termes i condicions')).toBeTruthy();
    expect(
      screen.getByText('Mòdul pendent de connectar amb el backend'),
    ).toBeTruthy();
  });

  it('lets managers create and edit products from the catalog', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');

    fireEvent.press(screen.getAllByText('Crear producte')[0]);
    expect(mockRouter.push).toHaveBeenCalledWith('/market/add-product');

    fireEvent.press(screen.getAllByText('Editar')[0]);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/market/edit/[id]',
      params: { id: 'tomato' },
    });
  });

  it('confirms and applies a product visibility change', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getByText('Amagar'));

    expect(
      screen.getByText('Vols amagar "Tomata" del mercat públic?'),
    ).toBeTruthy();
    fireEvent.press(screen.getAllByText('Amagar', { exact: true }).at(-1)!);

    await waitFor(() =>
      expect(updateMarketProduct).toHaveBeenCalledWith('tomato', {
        is_hidden: true,
      }),
    );
    expect(
      screen.getByText('El producte "Tomata" s’ha amagat correctament.'),
    ).toBeTruthy();
    expect(screen.getAllByText('Privats').length).toBeGreaterThan(0);
  });

  it('deletes a product only after confirmation', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getAllByLabelText('Eliminar producte')[0]);

    expect(
      screen.getByText(
        'Segur que vols eliminar "Tomata"? Aquesta acció no es pot desfer.',
      ),
    ).toBeTruthy();
    expect(deleteMarketProduct).not.toHaveBeenCalled();
    fireEvent.press(screen.getAllByText('Eliminar', { exact: true }).at(-1)!);

    await waitFor(() =>
      expect(deleteMarketProduct).toHaveBeenCalledWith('tomato'),
    );
    expect(screen.queryByText('Tomata')).toBeNull();
    expect(screen.getByText('S’ha eliminat "Tomata".')).toBeTruthy();
  });

  it('shows an empty catalog and routes to product creation', async () => {
    (getProductManagerStatus as jest.Mock).mockResolvedValue({
      can_manage_products: true,
    });
    (getMyMarketProducts as jest.Mock).mockResolvedValue([]);
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    expect(await screen.findByText('Encara no tens productes')).toBeTruthy();
    fireEvent.press(screen.getAllByText('Crear producte')[0]);
    expect(mockRouter.push).toHaveBeenCalledWith('/market/add-product');
  });

  it('shows load errors and lets the manager retry or return', async () => {
    (getProductManagerStatus as jest.Mock)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ can_manage_products: false });
    render(<ProductManagerScreen />);

    expect(await screen.findByText('offline')).toBeTruthy();
    fireEvent.press(screen.getByText('Torna-ho a provar'));
    expect(await screen.findByText('Accés restringit')).toBeTruthy();
    fireEvent.press(screen.getByText('Tornar'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('publishes a hidden product and reports visibility errors', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getAllByText('Publicar', { exact: true })[0]);
    expect(
      screen.getByText('Vols tornar a publicar "Patata" al mercat públic?'),
    ).toBeTruthy();
    fireEvent.press(screen.getAllByText('Publicar', { exact: true }).at(-1)!);

    await waitFor(() =>
      expect(updateMarketProduct).toHaveBeenCalledWith('potato', {
        is_hidden: false,
      }),
    );
    expect(
      screen.getByText('El producte "Patata" s’ha publicat correctament.'),
    ).toBeTruthy();
  });

  it('keeps a product when deletion fails and displays the server error', async () => {
    setAuthorized();
    (deleteMarketProduct as jest.Mock).mockRejectedValueOnce(
      new Error('delete failed'),
    );
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getAllByLabelText('Eliminar producte')[0]);
    fireEvent.press(screen.getAllByText('Eliminar', { exact: true }).at(-1)!);

    expect(await screen.findByText('delete failed')).toBeTruthy();
    expect(screen.getByText('Tomata')).toBeTruthy();
  });
});
