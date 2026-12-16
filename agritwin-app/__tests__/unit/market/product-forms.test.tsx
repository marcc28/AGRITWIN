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
  withdrawMarketProduct,
  getMyMarketProduct,
  saveProductPromotion,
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
  saveProductPromotion: jest.fn(),
  withdrawMarketProduct: jest.fn(),
  getMyMarketProduct: jest.fn(),
  saveProductPromotion: jest.fn(),
  updateMarketProduct: jest.fn(),
}));

// The date picker is native: a text input stands in for it.
jest.mock('@/components/DateField', () => ({
  DateField: ({
    value,
    onChange,
    placeholder,
  }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
  }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    const { TextInput } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return React.createElement(TextInput, {
      value,
      onChangeText: onChange,
      placeholder,
    });
  },
}));

jest.mock('@/services/auth', () => ({
  // A client-provider session: saving goes back to their product screen.
  getAuth: jest.fn().mockResolvedValue(null),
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
  image_urls: ['https://example.test/tomato.jpg'],
};

const droppedImage = {
  uri: 'blob:dropped-tomato',
  width: 120,
  height: 80,
  type: 'image',
} as ImagePicker.ImagePickerAsset;

/** Waits for the navigation that follows a save and runs it. */
async function runNavigationAfter(delay: number) {
  await waitFor(() =>
    expect(timeoutSpy.mock.calls.some(([, wait]) => wait === delay)).toBe(true),
  );
  const callback = timeoutSpy.mock.calls.find(
    ([, wait]) => wait === delay,
  )?.[0] as () => void;
  callback();
}

/** Fills every required field of the create form, photo included. */
function fillRequiredFields(rendered: ReturnType<typeof render>) {
  act(() =>
    rendered
      .UNSAFE_getByType(MarketProductImages)
      .props.onDropImages([droppedImage]),
  );
  fireEvent.changeText(
    screen.getByPlaceholderText('Nom del producte'),
    'Tomata',
  );
  fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2,50');
  fireEvent.changeText(screen.getByPlaceholderText('0,00 € / kg'), '3');
  fireEvent.changeText(screen.getByPlaceholderText('Unitats disponibles'), '5');
}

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
    (getMyMarketProduct as jest.Mock).mockResolvedValue(savedProduct);
    (updateMarketProduct as jest.Mock).mockResolvedValue(savedProduct);
    (withdrawMarketProduct as jest.Mock).mockResolvedValue(undefined);
    (saveProductPromotion as jest.Mock).mockResolvedValue(null);
  });

  afterEach(() => timeoutSpy.mockRestore());

  it('validates required fields before creating a product', async () => {
    const rendered = render(<AddProductScreen />);

    // The photo is required.
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));
    expect(
      await screen.findByText('Afegeix almenys una foto del producte.'),
    ).toBeTruthy();

    act(() =>
      rendered
        .UNSAFE_getByType(MarketProductImages)
        .props.onDropImages([droppedImage]),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));
    expect(
      await screen.findByText('Introdueix el nom del producte.'),
    ).toBeTruthy();

    // The price per kilo is required too.
    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      'Tomata',
    );
    fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2');
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));
    expect(
      await screen.findByText('Introdueix un preu per kg vàlid.'),
    ).toBeTruthy();
    expect(createMarketProduct).not.toHaveBeenCalled();
  });

  it('shows every wrong required field under the field itself', async () => {
    render(<AddProductScreen />);
    fireEvent.changeText(
      screen.getByPlaceholderText('Unitats disponibles'),
      '',
    );

    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    // One message under each required field, not one alert at the top.
    expect(await screen.findByTestId('product-form-name-error')).toBeTruthy();
    expect(screen.getByTestId('product-form-price-error')).toBeTruthy();
    expect(screen.getByTestId('product-form-price-per-kg-error')).toBeTruthy();
    expect(screen.getByTestId('product-form-units-error')).toBeTruthy();
    expect(screen.getByTestId('product-form-photos-error')).toBeTruthy();
    expect(
      screen.getByText('Afegeix almenys una foto del producte.'),
    ).toBeTruthy();
    // The optional fields never show an error.
    expect(
      screen.queryByTestId('product-form-technical-name-error'),
    ).toBeNull();
    expect(screen.queryByTestId('product-form-description-error')).toBeNull();
    expect(createMarketProduct).not.toHaveBeenCalled();

    // Fixing a field removes only its message.
    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      'Tomata',
    );
    expect(screen.queryByTestId('product-form-name-error')).toBeNull();
    expect(screen.getByTestId('product-form-price-error')).toBeTruthy();
  });

  it('creates a product with trimmed values and comma decimal prices', async () => {
    const rendered = render(<AddProductScreen />);

    act(() =>
      rendered
        .UNSAFE_getByType(MarketProductImages)
        .props.onDropImages([droppedImage]),
    );
    fireEvent.changeText(
      screen.getByPlaceholderText('Nom del producte'),
      ' Tomata ',
    );
    fireEvent.changeText(screen.getByPlaceholderText('Nom tècnic'), ' ');
    fireEvent.changeText(screen.getByPlaceholderText('Descripció'), ' ');
    fireEvent.changeText(screen.getByPlaceholderText('0,00 €'), '2,75');
    fireEvent.changeText(screen.getByPlaceholderText('0,00 € / kg'), '3,10');
    fireEvent.changeText(
      screen.getByPlaceholderText('Unitats disponibles'),
      '4',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    // Empty optional texts are stored as empty; a new product is on sale.
    await waitFor(() =>
      expect(createMarketProduct).toHaveBeenCalledWith({
        product: 'Tomata',
        tecnical_name: null,
        description: null,
        price: 2.75,
        price_per_kg: 3.1,
        left_units: 4,
        is_hidden: false,
        images: [droppedImage],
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

    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));

    await waitFor(() =>
      expect(
        screen.getByText(
          'Cal permetre l’accés a la galeria per seleccionar una foto.',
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

    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1),
    );
    expect(
      screen.queryByRole('button', { name: 'Eliminar la foto nova 1' }),
    ).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2),
    );
    expect(
      screen.queryByRole('button', { name: 'Eliminar la foto nova 1' }),
    ).toBeNull();

    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    expect(
      await screen.findByText('No s’ha pogut obrir la galeria de fotos.'),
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

    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await screen.findByRole('button', { name: 'Eliminar la foto nova 1' });
    fireEvent.press(
      screen.getByRole('button', { name: 'Eliminar la foto nova 1' }),
    );
    fireEvent(
      rendered.UNSAFE_getByType(require('react-native').Switch),
      'valueChange',
      false,
    );

    expect(
      screen.queryByRole('button', { name: 'Eliminar la foto nova 1' }),
    ).toBeNull();
    expect(
      rendered.UNSAFE_getByType(require('react-native').Switch).props.value,
    ).toBe(false);
  });

  it('saves dropped images and navigates to the manager after success', async () => {
    const rendered = render(<AddProductScreen />);
    fillRequiredFields(rendered);
    fireEvent.press(screen.getByRole('button', { name: 'Afegir producte' }));

    await waitFor(() =>
      expect(createMarketProduct).toHaveBeenCalledWith(
        expect.objectContaining({ images: [droppedImage] }),
      ),
    );
    await runNavigationAfter(1800);
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });

  it.each([
    [new Error('Server error'), 'Server error'],
    ['network failure', 'No s’ha pogut crear el producte. Torna-ho a provar.'],
  ])(
    'shows a useful error when product creation fails',
    async (failure, message) => {
      (createMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      const rendered = render(<AddProductScreen />);
      fillRequiredFields(rendered);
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
    fireEvent.press(screen.getByRole('button', { name: 'Desar canvis' }));

    await waitFor(() =>
      expect(updateMarketProduct).toHaveBeenCalledWith('tomato', {
        product: 'Tomata nova',
        tecnical_name: 'Solanum lycopersicum',
        description: null,
        price: 3.5,
        price_per_kg: 2.25,
        left_units: 8,
        is_hidden: false,
        // Without a new photo the current one stays.
        image_urls: ['https://example.test/tomato.jpg'],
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
      expect(screen.getByText('No s’ha indicat cap producte.')).toBeTruthy(),
    );
    expect(getMyMarketProduct).not.toHaveBeenCalled();
  });

  it.each([
    [new Error('Load failed'), 'Load failed'],
    ['offline', 'No s’ha pogut carregar el producte.'],
  ])(
    'shows a load error when the product request fails',
    async (failure, message) => {
      (getMyMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      render(<EditProductScreen />);

      expect(await screen.findByText(message as string)).toBeTruthy();
    },
  );

  it('covers edit field normalization, image changes, and validation', async () => {
    (getMyMarketProduct as jest.Mock).mockResolvedValueOnce({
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
    fireEvent.press(screen.getByRole('button', { name: 'Desar canvis' }));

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
    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await screen.findByText(
      'Cal permetre l’accés a la galeria per seleccionar una foto.',
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await waitFor(() =>
      expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(2),
    );
    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    await screen.findByRole('button', { name: 'Eliminar la foto nova 1' });
    act(() => imageControls().props.onRemoveNew(0));
    fireEvent.press(screen.getByRole('button', { name: 'Afegir fotos' }));
    expect(
      await screen.findByText('No s’ha pogut obrir la galeria de fotos.'),
    ).toBeTruthy();
    fireEvent(rendered.UNSAFE_getByType(Switch), 'valueChange', true);

    fireEvent.press(screen.getByRole('button', { name: 'Desar canvis' }));
    await waitFor(() => expect(updateMarketProduct).toHaveBeenCalledTimes(1));
    await runNavigationAfter(1800);
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });

  it.each([
    [new Error('Update failed'), 'Update failed'],
    ['offline', 'No s’han pogut desar els canvis.'],
  ])('shows an edit error when saving fails', async (failure, message) => {
    (updateMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByRole('button', { name: 'Desar canvis' }));
    expect(await screen.findByText(message as string)).toBeTruthy();
  });

  it.each([
    [new Error('Withdraw failed'), 'Withdraw failed'],
    ['offline', 'No s’ha pogut actualitzar el producte.'],
  ])(
    'shows a withdraw error and allows cancelling the confirmation',
    async (failure, message) => {
      (withdrawMarketProduct as jest.Mock).mockRejectedValueOnce(failure);
      render(<EditProductScreen />);
      await screen.findByDisplayValue('Tomata');
      fireEvent.press(screen.getByTestId('edit-product-withdraw'));
      fireEvent.press(screen.getByRole('button', { name: 'Cancel·lar' }));
      expect(
        screen.queryByText(/Vols retirar «Tomata» del mercat\?/),
      ).toBeNull();
      fireEvent.press(screen.getByTestId('edit-product-withdraw'));
      fireEvent.press(screen.getByRole('button', { name: 'Retirar' }));
      expect(await screen.findByText(message as string)).toBeTruthy();
    },
  );

  it('returns to the manager when the edit form is cancelled', async () => {
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByRole('button', { name: 'Cancelar' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('closes the edit withdraw confirmation from the system callback', async () => {
    render(<EditProductScreen />);
    await screen.findByDisplayValue('Tomata');
    fireEvent.press(screen.getByTestId('edit-product-withdraw'));
    const modal = screen
      .UNSAFE_getAllByType(Modal)
      .find((item) => item.props.visible)!;
    act(() => modal.props.onRequestClose());
    expect(screen.queryByText(/Vols retirar «Tomata» del mercat\?/)).toBeNull();
  });

  it('asks before withdrawing an edited product and withdraws after confirmation', async () => {
    render(<EditProductScreen />);

    await waitFor(() =>
      expect(screen.getByDisplayValue('Tomata')).toBeTruthy(),
    );
    fireEvent.press(screen.getByTestId('edit-product-withdraw'));
    expect(screen.getByText(/Vols retirar «Tomata» del mercat\?/)).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Retirar' }));

    await waitFor(() =>
      expect(withdrawMarketProduct).toHaveBeenCalledWith('tomato'),
    );
    expect(
      await screen.findByText('«Tomata» s’ha retirat del mercat.'),
    ).toBeTruthy();
    await runNavigationAfter(1200);
    expect(mockRouter.replace).toHaveBeenCalledWith('/market/product_manager');
  });

  describe('promotion', () => {
    const savedPromotion = {
      type: 'percent_20',
      starts_on: '2026-12-10',
      ends_on: '2026-12-20',
      is_active: true,
      offer_price: '2.00',
    };

    const save = () =>
      fireEvent.press(screen.getByRole('button', { name: 'Desar canvis' }));

    it('saves a new promotion with its type and dates', async () => {
      render(<EditProductScreen />);
      await screen.findByDisplayValue('Tomata');

      fireEvent.press(screen.getByTestId('promotion-type-two_for_one'));
      fireEvent.changeText(
        screen.getByPlaceholderText('Data d’inici'),
        '2026-12-14',
      );
      fireEvent.changeText(
        screen.getByPlaceholderText('Data de fi'),
        '2026-12-21',
      );
      save();

      await waitFor(() =>
        expect(saveProductPromotion).toHaveBeenCalledWith(
          'tomato',
          {
            type: 'two_for_one',
            starts_on: '2026-12-14',
            ends_on: '2026-12-21',
          },
          false,
        ),
      );
      expect(updateMarketProduct).toHaveBeenCalled();
    });

    it('edits the promotion the product already has', async () => {
      (getMyMarketProduct as jest.Mock).mockResolvedValue({
        ...savedProduct,
        promotion: savedPromotion,
      });
      render(<EditProductScreen />);

      expect(await screen.findByDisplayValue('2026-12-10')).toBeTruthy();
      expect(
        screen.getByTestId('promotion-type-percent_20').props.accessibilityState
          .selected,
      ).toBe(true);
      fireEvent.press(screen.getByTestId('promotion-type-percent_50'));
      save();

      await waitFor(() =>
        expect(saveProductPromotion).toHaveBeenCalledWith(
          'tomato',
          {
            type: 'percent_50',
            starts_on: '2026-12-10',
            ends_on: '2026-12-20',
          },
          true,
        ),
      );
    });

    it('removes the promotion when the owner takes it out', async () => {
      (getMyMarketProduct as jest.Mock).mockResolvedValue({
        ...savedProduct,
        promotion: savedPromotion,
      });
      render(<EditProductScreen />);
      await screen.findByDisplayValue('2026-12-10');

      fireEvent.press(screen.getByTestId('promotion-remove'));

      expect(screen.queryByTestId('promotion-remove')).toBeNull();
      expect(screen.getByPlaceholderText('Data d’inici').props.value).toBe('');
      save();
      await waitFor(() =>
        expect(saveProductPromotion).toHaveBeenCalledWith('tomato', null, true),
      );
    });

    it('does not save a wrong promotion and shows why under it', async () => {
      render(<EditProductScreen />);
      await screen.findByDisplayValue('Tomata');

      fireEvent.press(screen.getByTestId('promotion-type-percent_20'));
      fireEvent.changeText(
        screen.getByPlaceholderText('Data d’inici'),
        '2026-12-21',
      );
      fireEvent.changeText(
        screen.getByPlaceholderText('Data de fi'),
        '2026-12-14',
      );
      save();

      expect(screen.getByTestId('promotion-error')).toHaveTextContent(
        /La data de fi no pot ser anterior a la d’inici\./,
      );
      expect(updateMarketProduct).not.toHaveBeenCalled();
      expect(saveProductPromotion).not.toHaveBeenCalled();

      // Changing the promotion clears its message.
      fireEvent.press(screen.getByTestId('promotion-type-percent_50'));
      expect(screen.queryByTestId('promotion-error')).toBeNull();
    });

    it('shows the backend promotion error in the user language', async () => {
      (saveProductPromotion as jest.Mock).mockRejectedValue(
        new Error('PROMOTION_ALREADY_EXISTS'),
      );
      render(<EditProductScreen />);
      await screen.findByDisplayValue('Tomata');

      fireEvent.press(screen.getByTestId('promotion-type-three_for_one'));
      fireEvent.changeText(
        screen.getByPlaceholderText('Data d’inici'),
        '2026-12-14',
      );
      fireEvent.changeText(
        screen.getByPlaceholderText('Data de fi'),
        '2026-12-14',
      );
      save();

      expect(
        await screen.findByText('Aquest producte ja té una promoció.'),
      ).toBeTruthy();
      expect(mockRouter.replace).not.toHaveBeenCalled();
    });
  });
});
