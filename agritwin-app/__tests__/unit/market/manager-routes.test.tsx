import React from 'react';
import { Alert, Modal } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import ProductManagerScreen from '@/app/market/product_manager';
import LegacyManagerScreen from '@/app/market/edit';
import LegalTermsRoute from '@/app/market/legal_terms';
import {
  getMyMarketProducts,
  getProductManagerStatus,
  updateMarketProduct,
  withdrawMarketProduct,
} from '@/services/api_market';
import { clearAuth, getAuth } from '@/services/auth';

const mockRouter = {
  back: jest.fn(),
  dismissTo: jest.fn(),
  push: jest.fn(),
  replace: jest.fn(),
};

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
  withdrawMarketProduct: jest.fn(),
}));

jest.mock('@/services/auth', () => ({
  clearAuth: jest.fn(),
  getAuth: jest.fn(),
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
    (withdrawMarketProduct as jest.Mock).mockResolvedValue(undefined);
    (getAuth as jest.Mock).mockResolvedValue(null);
    (clearAuth as jest.Mock).mockResolvedValue(undefined);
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

  it('opens product management from the overview card', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Gestió de productes'));
    expect(await screen.findByText('Els teus productes')).toBeTruthy();
  });

  it('opens the legal information section from the manager overview', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await waitFor(() =>
      expect(screen.getByText('Centre de gestió')).toBeTruthy(),
    );
    fireEvent.press(
      screen.getAllByText('Termes legals')[1].parent?.parent as never,
    );
    expect(screen.getByText('Termes i condicions')).toBeTruthy();
    expect(screen.getByText('Avís de privacitat')).toBeTruthy();
    expect(screen.getByText('Política de seguretat')).toBeTruthy();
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

  it('withdraws a product only after confirmation and keeps it in the list', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getByLabelText('Retirar el producte'));

    expect(screen.getByText(/Vols retirar «Tomata» del mercat\?/)).toBeTruthy();
    expect(withdrawMarketProduct).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('my-product-confirm'));

    await waitFor(() =>
      expect(withdrawMarketProduct).toHaveBeenCalledWith('tomato'),
    );
    expect(updateMarketProduct).not.toHaveBeenCalled();
    expect(screen.getByText('«Tomata» s’ha retirat del mercat.')).toBeTruthy();
    // The row is kept: the product stays in the list, now withdrawn.
    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.getAllByText('Retirat').length).toBeGreaterThan(1);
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
    fireEvent.press(screen.getByText('Tornar'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    fireEvent.press(screen.getByText('Torna-ho a provar'));
    expect(await screen.findByText('Accés restringit')).toBeTruthy();
    fireEvent.press(screen.getByText('Tornar'));
    expect(mockRouter.back).toHaveBeenCalledTimes(2);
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

  it('reports a fallback error when the withdraw rejects unexpectedly', async () => {
    setAuthorized();
    (withdrawMarketProduct as jest.Mock).mockRejectedValueOnce('offline');
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getByLabelText('Retirar el producte'));
    fireEvent.press(screen.getByTestId('my-product-confirm'));

    expect(
      await screen.findByText('No s’ha pogut actualitzar el producte.'),
    ).toBeTruthy();
  });

  it('returns to the market from the client-provider products screen', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);
    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('arrow-back'));
    expect(mockRouter.dismissTo).toHaveBeenCalledWith('/app/market');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('keeps a product on sale when the withdraw is rejected for another owner', async () => {
    setAuthorized();
    (withdrawMarketProduct as jest.Mock).mockRejectedValueOnce(
      new Error('PRODUCT_NOT_OWNED'),
    );
    render(<ProductManagerScreen />);

    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getByLabelText('Retirar el producte'));
    fireEvent.press(screen.getByTestId('my-product-confirm'));

    // The backend code is shown in the user's language.
    expect(
      await screen.findByText(
        'Aquest producte és d’un altre proveïdor. Només pots canviar els teus productes.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.getAllByText('A la venda').length).toBeGreaterThan(1);
  });

  it('filters the provider products with the total, on sale and withdrawn cards', async () => {
    (getAuth as jest.Mock).mockResolvedValue({
      token: 'provider-token',
      account_type: 'provider',
    });
    (getMyMarketProducts as jest.Mock).mockResolvedValue(products);
    render(<ProductManagerScreen />);
    await screen.findByText('Tomata');
    expect(screen.getByText('Patata')).toBeTruthy();

    // On sale: only the products in the market.
    fireEvent.press(screen.getByTestId('my-products-filter-onSale'));
    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.queryByText('Patata')).toBeNull();
    expect(screen.getByTestId('my-products-count')).toHaveTextContent('1');
    expect(
      screen.getByTestId('my-products-filter-onSale').props.accessibilityState,
    ).toEqual(expect.objectContaining({ selected: true }));

    // Withdrawn: only the hidden products.
    fireEvent.press(screen.getByTestId('my-products-filter-withdrawn'));
    expect(screen.getByText('Patata')).toBeTruthy();
    expect(screen.queryByText('Tomata')).toBeNull();

    // Pressing the selected card again shows every product.
    fireEvent.press(screen.getByTestId('my-products-filter-withdrawn'));
    expect(screen.getByText('Tomata')).toBeTruthy();
    expect(screen.getByText('Patata')).toBeTruthy();
    expect(screen.getByTestId('my-products-count')).toHaveTextContent('2');
  });

  it('explains an empty filter and goes back to every product', async () => {
    (getAuth as jest.Mock).mockResolvedValue({
      token: 'provider-token',
      account_type: 'provider',
    });
    (getMyMarketProducts as jest.Mock).mockResolvedValue([products[0]]);
    render(<ProductManagerScreen />);
    await screen.findByText('Tomata');

    fireEvent.press(screen.getByTestId('my-products-filter-withdrawn'));

    expect(screen.getByText('No tens cap producte retirat.')).toBeTruthy();
    expect(screen.queryByText('Tomata')).toBeNull();
    fireEvent.press(screen.getByText('Mostra’ls tots'));
    expect(screen.getByText('Tomata')).toBeTruthy();
  });

  it('loads provider products without manager permission checks or an extra log out', async () => {
    (getAuth as jest.Mock).mockResolvedValue({
      token: 'provider-token',
      account_type: 'provider',
    });
    (getMyMarketProducts as jest.Mock).mockResolvedValue(products);
    render(<ProductManagerScreen />);

    expect(await screen.findByText('Tomata')).toBeTruthy();
    expect(getProductManagerStatus).not.toHaveBeenCalled();
    expect(screen.queryByText('Productes')).toBeNull();
    expect(screen.getByText('Els meus productes')).toBeTruthy();
    // Log out is in the profile, as for the other accounts.
    expect(screen.queryByTestId('product-manager-logout')).toBeNull();
    expect(clearAuth).not.toHaveBeenCalled();
  });

  it('shows the refresh indicator while a catalog refresh is pending', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);
    await screen.findByText('Centre de gestió');

    let finishRefresh!: (items: typeof products) => void;
    (getMyMarketProducts as jest.Mock).mockReturnValueOnce(
      new Promise((resolve) => {
        finishRefresh = resolve;
      }),
    );
    expect(screen.getByText('refresh-outline')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Torna-ho a provar'));
    expect(screen.queryByText('refresh-outline')).toBeNull();

    finishRefresh(products);
    await waitFor(() => expect(getMyMarketProducts).toHaveBeenCalledTimes(2));
  });

  it('closes the confirmation and result modals with their system callbacks', async () => {
    setAuthorized();
    render(<ProductManagerScreen />);
    await screen.findByText('Centre de gestió');
    fireEvent.press(screen.getByText('Productes'));
    await screen.findByText('Tomata');
    fireEvent.press(screen.getByLabelText('Retirar el producte'));

    fireEvent.press(screen.getAllByText('Cancel·lar').at(-1)!);
    expect(screen.queryByText(/Vols retirar «Tomata» del mercat\?/)).toBeNull();

    fireEvent.press(screen.getByLabelText('Retirar el producte'));
    const reopenedVisibilityModal = screen
      .UNSAFE_getAllByType(Modal)
      .find((modal) => modal.props.visible)!;
    act(() => reopenedVisibilityModal.props.onRequestClose());
    expect(screen.queryByText(/Vols retirar «Tomata» del mercat\?/)).toBeNull();

    fireEvent.press(screen.getByLabelText('Retirar el producte'));
    fireEvent.press(screen.getByTestId('my-product-confirm'));
    await screen.findByText('«Tomata» s’ha retirat del mercat.');
    const resultModal = screen
      .UNSAFE_getAllByType(Modal)
      .find((modal) => modal.props.visible)!;
    act(() => resultModal.props.onRequestClose());
    expect(screen.queryByText('«Tomata» s’ha retirat del mercat.')).toBeNull();
  });
});
