import React from 'react';
import { Alert } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';

import AddProductScreen from '@/app/market/add-product';
import EditProductScreen from '@/app/market/edit/[id]';
import {
  createMarketProduct,
  deleteMarketProduct,
  getMarketProduct,
  updateMarketProduct,
} from '@/services/api_market';

const mockRouter = { back: jest.fn(), push: jest.fn(), replace: jest.fn() };
let mockProductId: string | undefined = 'tomato';
let timeoutSpy: jest.SpyInstance;

jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: () => ({ id: mockProductId }),
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 8, left: 0 }),
}));

jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock('@/services/api_market', () => ({
  createMarketProduct: jest.fn(),
  deleteMarketProduct: jest.fn(),
  getMarketProduct: jest.fn(),
  updateMarketProduct: jest.fn(),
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

const savedProduct = {
  id: 'tomato',
  product: 'Tomata',
  tecnical_name: 'Solanum lycopersicum',
  price: 2.5,
  price_per_kg: 2.25,
  left_units: 8,
  is_hidden: false,
  image_url: null,
};

describe('market product forms', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const originalSetTimeout = global.setTimeout;
    timeoutSpy = jest
      .spyOn(global, 'setTimeout')
      .mockImplementation(((
        callback: TimerHandler,
        delay?: number,
        ...args: unknown[]
      ) =>
        delay === 1800 || delay === 1200
          ? (0 as unknown as ReturnType<typeof setTimeout>)
          : originalSetTimeout(callback, delay, ...args)) as typeof setTimeout);
    mockProductId = 'tomato';
    (createMarketProduct as jest.Mock).mockResolvedValue(savedProduct);
    (getMarketProduct as jest.Mock).mockResolvedValue(savedProduct);
    (updateMarketProduct as jest.Mock).mockResolvedValue(savedProduct);
    (deleteMarketProduct as jest.Mock).mockResolvedValue(undefined);
  });

  afterEach(() => timeoutSpy.mockRestore());

  it('validates required fields before creating a product', async () => {
    render(<AddProductScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    await waitFor(() =>
      expect(screen.getByText('Introdueix el nom del producte.')).toBeTruthy(),
    );
    expect(createMarketProduct).not.toHaveBeenCalled();
  });

  it('creates a product with trimmed values and comma decimal prices', async () => {
    render(<AddProductScreen />);

    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      ' Tomata ',
    );
    fireEvent.changeText(screen.getByPlaceholderText('Nom tècnic'), ' ');
    fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2,75');
    fireEvent.changeText(
      screen.getByPlaceholderText('Unitats disponibles'),
      '4',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    await waitFor(() =>
      expect(createMarketProduct).toHaveBeenCalledWith({
        product: 'Tomata',
        tecnical_name: null,
        price: 2.75,
        price_per_kg: null,
        left_units: 4,
        is_hidden: true,
        image: null,
      }),
    );
    expect(
      screen.getByText('El producte s’ha afegit correctament al mercat.'),
    ).toBeTruthy();
  });

  it('reports a denied image permission without opening the picker', async () => {
    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockResolvedValue({
      granted: false,
    });
    render(<AddProductScreen />);

    fireEvent.press(screen.getByText('Afegeix una fotografia'));

    await waitFor(() =>
      expect(
        screen.getByText(
          'Cal permetre l’accés a la galeria per seleccionar una imatge.',
        ),
      ).toBeTruthy(),
    );
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it('loads the selected product and saves normalized changes', async () => {
    render(<EditProductScreen />);

    await waitFor(() =>
      expect(screen.getByPlaceholderText('Nom del producte').props.value).toBe(
        'Tomata',
      ),
    );
    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      ' Tomata nova ',
    );
    fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '3,50');
    fireEvent.press(screen.getByRole('button', { name: 'Guardar canvis' }));

    await waitFor(() =>
      expect(updateMarketProduct).toHaveBeenCalledWith('tomato', {
        product: 'Tomata nova',
        tecnical_name: 'Solanum lycopersicum',
        price: 3.5,
        price_per_kg: 2.25,
        left_units: 8,
        is_hidden: false,
        image: null,
        remove_image: false,
      }),
    );
    expect(
      screen.getByText('El producte s’ha actualitzat correctament.'),
    ).toBeTruthy();
  });

  it('shows a useful error when the edit route has no product id', async () => {
    mockProductId = undefined;
    render(<EditProductScreen />);

    await waitFor(() =>
      expect(screen.getByText("No s'ha indicat cap producte.")).toBeTruthy(),
    );
    expect(getMarketProduct).not.toHaveBeenCalled();
  });

  it('asks before deleting an edited product and deletes after confirmation', async () => {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    render(<EditProductScreen />);

    await waitFor(() =>
      expect(screen.getByDisplayValue('Tomata')).toBeTruthy(),
    );
    fireEvent.press(screen.getByText('Eliminar producte'));

    expect(alertSpy).toHaveBeenCalledWith(
      'Eliminar producte',
      'Segur que vols eliminar "Tomata"? Aquesta acció no es pot desfer.',
      expect.any(Array),
    );
    const actions = alertSpy.mock.calls[0][2] as Array<{
      text: string;
      onPress?: () => void;
      style?: string;
    }>;
    actions.find((action) => action.style === 'destructive')?.onPress?.();

    await waitFor(() =>
      expect(deleteMarketProduct).toHaveBeenCalledWith('tomato'),
    );
    alertSpy.mockRestore();
  });
});
