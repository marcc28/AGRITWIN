import React from 'react';
import { Modal, Switch } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';

import AddProductScreen from '@/app/market/add-product';
import EditProductScreen from '@/app/market/edit/[id]';
import MarketProductFormFields from '@/components/market/MarketProductFormFields';
import MarketProductImages from '@/components/market/MarketProductImages';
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
        images: [],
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

    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));

    await waitFor(() =>
      expect(
        screen.getByText(
          'Cal permetre l’accés a la galeria per seleccionar una imatge.',
        ),
      ).toBeTruthy(),
    );
    expect(ImagePicker.launchImageLibraryAsync).not.toHaveBeenCalled();
  });

  it('handles cancelled image selections and picker failures', async () => {
    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock)
      .mockResolvedValueOnce({ canceled: true, assets: [] })
      .mockResolvedValueOnce({ canceled: false, assets: [] })
      .mockRejectedValueOnce(new Error('Picker unavailable'));

    render(<AddProductScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1),
    );
    expect(
      screen.queryByRole('button', { name: 'Eliminar imatge nova 1' }),
    ).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2),
    );
    expect(
      screen.queryByRole('button', { name: 'Eliminar imatge nova 1' }),
    ).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    expect(
      await screen.findByText('No s’ha pogut obrir la galeria d’imatges.'),
    ).toBeTruthy();
  });

  it('adds and removes images selected from the gallery and toggles visibility', async () => {
    const image = {
      uri: 'file:///tomato.png',
      width: 120,
      height: 80,
    } as ImagePicker.ImagePickerAsset;
    (
      ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock
    ).mockResolvedValue({
      granted: true,
    });
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValue({
      canceled: false,
      assets: [image],
    });
    const rendered = render(<AddProductScreen />);

    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await screen.findByRole('button', { name: 'Eliminar imatge nova 1' });
    fireEvent.press(
      screen.getByRole('button', { name: 'Eliminar imatge nova 1' }),
    );
    fireEvent(
      rendered.UNSAFE_getByType(require('react-native').Switch),
      'valueChange',
      false,
    );

    expect(
      screen.queryByRole('button', { name: 'Eliminar imatge nova 1' }),
    ).toBeNull();
    expect(
      rendered.UNSAFE_getByType(require('react-native').Switch).props.value,
    ).toBe(false);
  });

  it('saves dropped images and navigates to the manager after success', async () => {
    const image = {
      uri: 'blob:dropped-tomato',
      width: 120,
      height: 80,
      type: 'image',
    } as ImagePicker.ImagePickerAsset;
    const rendered = render(<AddProductScreen />);
    const imagePicker = rendered.UNSAFE_getByType(MarketProductImages);
    act(() => imagePicker.props.onDropImages([image]));

    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      'Tomata',
    );
    fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2,50');
    fireEvent.changeText(
      screen.getByPlaceholderText('Unitats disponibles'),
      '5',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    await waitFor(() =>
      expect(createMarketProduct).toHaveBeenCalledWith(
        expect.objectContaining({ images: [image] }),
      ),
    );
    const navigationCallback = timeoutSpy.mock.calls.find(
      ([, delay]) => delay === 1800,
    )?.[0] as (() => void) | undefined;
    navigationCallback?.();
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });

  it.each([
    [new Error('Server error'), 'Server error'],
    ['network failure', 'No s’ha pogut crear el producte. Torna-ho a provar.'],
  ])(
    'shows a useful error when product creation fails',
    async (failure, message) => {
      (createMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      render(<AddProductScreen />);

      fireEvent.changeText(
        screen.getByPlaceholderText('Nom del producte'),
        'Tomata',
      );
      fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2,50');
      fireEvent.changeText(
        screen.getByPlaceholderText('Unitats disponibles'),
        '5',
      );
      fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

      expect(await screen.findByText(message)).toBeTruthy();
    },
  );

  it('returns to the manager when the add-product form is cancelled', () => {
    render(<AddProductScreen />);
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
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
        image_urls: [],
        images: [],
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

  it.each([
    [new Error('Load failed'), 'Load failed'],
    ['offline', 'No s’ha pogut carregar el producte.'],
  ])(
    'shows a load error when the product request fails',
    async (failure, message) => {
      (getMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      render(<EditProductScreen />);

      expect(await screen.findByText(message as string)).toBeTruthy();
    },
  );

  it('covers edit field normalization, image changes, and validation', async () => {
    (getMarketProduct as jest.Mock).mockResolvedValueOnce({
      ...savedProduct,
      price_per_kg: null,
      image_urls: ['https://example.test/a.jpg', 'https://example.test/b.jpg'],
    });
    const rendered = render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');

    const fields = rendered.UNSAFE_getByType(MarketProductFormFields);
    act(() => {
      fields.props.onUnitsChange('not a number');
      fields.props.onUnitsChange('12');
      fields.props.onDecimalChange('price', 'not a price');
      fields.props.onDecimalChange('price', '3,25');
      fields.props.onDecimalChange('price_per_kg', '4,50');
    });
    const images = rendered.UNSAFE_getByType(MarketProductImages);
    act(() => {
      images.props.onDropImages([
        {
          uri: 'blob:added',
          width: 40,
          height: 40,
        } as ImagePicker.ImagePickerAsset,
      ]);
      images.props.onRemoveExisting('https://example.test/a.jpg');
      images.props.onRemoveNew(0);
    });
    fireEvent.changeText(screen.getByPlaceholderText('Nom del producte'), '');
    fireEvent.press(screen.getByRole('button', { name: 'Guardar canvis' }));

    expect(
      await screen.findByText('Introdueix el nom del producte.'),
    ).toBeTruthy();
    expect(updateMarketProduct).not.toHaveBeenCalled();
    expect(
      rendered.UNSAFE_getByType(MarketProductFormFields).props.form.left_units,
    ).toBe('12');
  });

  it('covers image picker outcomes and edit success navigation', async () => {
    (ImagePicker.requestMediaLibraryPermissionsAsync as jest.Mock)
      .mockResolvedValueOnce({ granted: false })
      .mockResolvedValue({ granted: true });
    (ImagePicker.launchImageLibraryAsync as jest.Mock)
      .mockResolvedValueOnce({ canceled: true, assets: [] })
      .mockResolvedValueOnce({ canceled: false, assets: [] })
      .mockResolvedValueOnce({
        canceled: false,
        assets: [{ uri: 'file:///new.png', width: 10, height: 10 }],
      })
      .mockRejectedValueOnce(new Error('Picker unavailable'));
    const rendered = render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');

    const imageControls = () => rendered.UNSAFE_getByType(MarketProductImages);
    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await screen.findByText(
      'Cal permetre l’accés a la galeria per seleccionar una imatge.',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    await screen.findByRole('button', { name: 'Eliminar imatge nova 1' });
    act(() => imageControls().props.onRemoveNew(0));
    fireEvent.press(screen.getByRole('button', { name: 'Afegir imatges' }));
    expect(
      await screen.findByText('No s’ha pogut obrir la galeria d’imatges.'),
    ).toBeTruthy();
    fireEvent(rendered.UNSAFE_getByType(Switch), 'valueChange', true);

    fireEvent.press(screen.getByRole('button', { name: 'Guardar canvis' }));
    await waitFor(() => expect(updateMarketProduct).toHaveBeenCalledTimes(1));
    const navigationCallback = timeoutSpy.mock.calls.find(
      ([, delay]) => delay === 1800,
    )?.[0] as (() => void) | undefined;
    navigationCallback?.();
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });

  it.each([
    [new Error('Update failed'), 'Update failed'],
    ['offline', 'No s’han pogut desar els canvis.'],
  ])('shows an edit error when saving fails', async (failure, message) => {
    (updateMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByRole('button', { name: 'Guardar canvis' }));
    expect(await screen.findByText(message as string)).toBeTruthy();
  });

  it.each([
    [new Error('Delete failed'), 'Delete failed'],
    ['offline', 'No s’ha pogut eliminar el producte'],
  ])(
    'shows a delete error and allows cancelling the confirmation',
    async (failure, message) => {
      (deleteMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      render(<EditProductScreen />);
      await screen.findByDisplayValue('Tomata');
      fireEvent.press(screen.getByTestId('edit-product-delete'));
      fireEvent.press(screen.getByRole('button', { name: 'Cancel·lar' }));
      expect(
        screen.queryByText(
          'Segur que vols eliminar "Tomata"? Aquesta acció no es pot desfer.',
        ),
      ).toBeNull();
      fireEvent.press(screen.getByTestId('edit-product-delete'));
      fireEvent.press(screen.getByRole('button', { name: 'Eliminar' }));
      expect(await screen.findByText(message as string)).toBeTruthy();
    },
  );

  it('returns to the manager when the edit form is cancelled', async () => {
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('closes the edit delete confirmation from the system callback', async () => {
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByTestId('edit-product-delete'));
    const modal = screen
      .UNSAFE_getAllByType(Modal)
      .find((item) => item.props.visible)!;
    act(() => modal.props.onRequestClose());
    expect(
      screen.queryByText(
        'Segur que vols eliminar "Tomata"? Aquesta acció no es pot desfer.',
      ),
    ).toBeNull();
  });

  it('asks before deleting an edited product and deletes after confirmation', async () => {
    render(<EditProductScreen />);

    await waitFor(() =>
      expect(screen.getByDisplayValue('Tomata')).toBeTruthy(),
    );
    fireEvent.press(screen.getByTestId('edit-product-delete'));
    expect(
      screen.getByText(
        'Segur que vols eliminar "Tomata"? Aquesta acció no es pot desfer.',
      ),
    ).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() =>
      expect(deleteMarketProduct).toHaveBeenCalledWith('tomato'),
    );
    const navigationCallback = timeoutSpy.mock.calls.find(
      ([, delay]) => delay === 1200,
    )?.[0] as (() => void) | undefined;
    navigationCallback?.();
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });
});
