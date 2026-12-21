import React from 'react';
import { Pressable, Text, View } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import ManageFieldCropsScreen from '@/app/editar_crops';
import { router, useLocalSearchParams } from 'expo-router';
import { getAuth } from '@/services/auth';
import {
  createFieldCrop,
  deleteFieldCrop,
  getFieldZones,
  updateFieldCrop,
} from '@/services/api_fieldCrops';
import {
  listFaoCrops,
  resolveFaoCrop,
  suggestFaoCrops,
} from '@/services/api_crops';
import { queryClient } from '@/services/queryClient';

jest.mock('react-i18next', () => ({
  useTranslation: (() => {
    const mockTranslate = (key: string) => key;
    return () => ({ t: mockTranslate });
  })(),
}));

jest.mock('expo-router', () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({ id: '3' })),
}));

jest.mock('@/services/auth', () => ({ getAuth: jest.fn() }));
jest.mock('@/services/api_fieldCrops', () => ({
  createFieldCrop: jest.fn(),
  deleteFieldCrop: jest.fn(),
  getFieldZones: jest.fn(),
  updateFieldCrop: jest.fn(),
}));
jest.mock('@/services/api_crops', () => ({
  listFaoCrops: jest.fn(),
  resolveFaoCrop: jest.fn(),
  suggestFaoCrops: jest.fn(),
}));
jest.mock('@/services/queries', () => ({
  fieldCropsQuery: (id: number) => ({ queryKey: ['field-crops', id] }),
}));
jest.mock('@/services/queryClient', () => ({
  queryClient: { query: jest.fn() },
}));
jest.mock('@/components/FieldCropForm', () => {
  const {
    View: MockView,
    Text: MockText,
    Pressable: MockPressable,
  } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    FieldCropForm: (props: {
      existingCrops: Array<{ id: number | string; crop_name?: string }>;
      availableCrops: Array<{ id: string | number; name: string }>;
      onEditZoneCrop: (crop: { id: number | string }) => void;
      selectedCropId: string;
      selectedCropName: string;
      selectedZoneId: number | null;
      onSearchCrop?: (query: string) => void;
      setSelectedCropId: (value: string) => void;
      setSelectedCropName: (value: string) => void;
      setPlantedAt: (value: string) => void;
      setExpectedHarvestAt: (value: string) => void;
      setCropNotes: (value: string) => void;
      onLoadMore: () => void;
      onAdd: () => void;
      showCropForm: boolean;
      setShowCropForm: (value: boolean) => void;
      onShowCropForm: () => void;
    }) => (
      <MockView>
        <MockText testID="selected-crop-state">
          {props.selectedCropName}:{props.selectedCropId}:{props.selectedZoneId}
        </MockText>
        <MockText testID="available-crop-state">
          {props.availableCrops.map((crop) => crop.name).join('|')}
        </MockText>
        <MockText testID="existing-crop-state">
          {props.existingCrops
            .map((crop) => crop.crop_name ?? crop.id)
            .join('|')}
        </MockText>
        {props.existingCrops.map((crop) => (
          <MockView key={String(crop.id)}>
            <MockText>{crop.crop_name ?? `crop-${crop.id}`}</MockText>
            <MockPressable
              testID={`edit-crop-${crop.id}`}
              onPress={() => props.onEditZoneCrop(crop)}
            >
              <MockText>Edit crop</MockText>
            </MockPressable>
          </MockView>
        ))}
        <MockPressable testID="load-next-page" onPress={props.onLoadMore}>
          <MockText>Load next crop page</MockText>
        </MockPressable>
        <MockPressable
          testID="draft-valid"
          onPress={() => {
            props.setSelectedCropId('0356');
            props.setSelectedCropName('Tomàquet');
            props.setPlantedAt('2026-04-01');
            props.setExpectedHarvestAt('2026-08-01');
            props.setCropNotes(' notes ');
          }}
        >
          <MockText>Prepare draft</MockText>
        </MockPressable>
        <MockPressable
          testID="draft-invalid"
          onPress={() => props.setPlantedAt('bad')}
        >
          <MockText>Prepare invalid draft</MockText>
        </MockPressable>
        <MockPressable testID="submit-crop" onPress={props.onAdd}>
          <MockText>Submit crop</MockText>
        </MockPressable>
        <MockPressable
          testID="search-recommended-crop"
          onPress={() => props.onSearchCrop?.('Tomàquet')}
        >
          <MockText>Search recommended crop</MockText>
        </MockPressable>
        <MockPressable
          testID="clear-crop-search"
          onPress={() => props.onSearchCrop?.('')}
        >
          <MockText>Clear crop search</MockText>
        </MockPressable>
        {props.showCropForm ? (
          <MockPressable
            testID="collapse-form"
            onPress={() => props.setShowCropForm(false)}
          >
            <MockText>Collapse form</MockText>
          </MockPressable>
        ) : (
          <MockPressable testID="show-crop-form" onPress={props.onShowCropForm}>
            <MockText>Show crop form</MockText>
          </MockPressable>
        )}
      </MockView>
    ),
  };
});

const mockedParams = useLocalSearchParams as jest.Mock;

describe('editar crops screen', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockedParams.mockReturnValue({ id: '3' });
    (getAuth as jest.Mock).mockResolvedValue({ token: 'token' });
    (queryClient.query as jest.Mock).mockResolvedValue([
      {
        id: 21,
        field_id: 3,
        zone_id: 7,
        zone_name: 'North',
        crop_id: 2,
        crop_name: 'Ceba',
        crop_fao_id: '0356',
        planted_at: '2026-03-01',
        expected_harvest_at: '2026-07-01',
        notes: 'old notes',
      },
    ]);
    (listFaoCrops as jest.Mock).mockResolvedValue([
      { id: 9, fao_id: '0356', name: 'Tomàquet' },
    ]);
    (getFieldZones as jest.Mock).mockResolvedValue([
      { id: 9, field_id: 3, name: 'North', points: [], is_virtual: false },
    ]);
    (resolveFaoCrop as jest.Mock).mockResolvedValue({
      id: 9,
      fao_id: '0356',
      name: 'Tomàquet',
    });
    (createFieldCrop as jest.Mock).mockResolvedValue({
      id: 22,
      field_id: 3,
      crop_id: 9,
      crop_name: 'Tomàquet',
    });
    (deleteFieldCrop as jest.Mock).mockResolvedValue(undefined);
    (updateFieldCrop as jest.Mock).mockResolvedValue({
      id: 21,
      field_id: 3,
      zone_id: 7,
      crop_id: 9,
      crop_name: 'Tomàquet',
    });
  });

  it('loads the crop list and saves then returns to crop detail', async () => {
    render(<ManageFieldCropsScreen />);
    expect((await screen.findAllByText('Ceba')).length).toBeGreaterThan(0);
    expect(screen.getByText('settings.manageCrops.zone: North')).toBeTruthy();
    fireEvent.press(screen.getByTestId('draft-valid'));
    fireEvent.press(screen.getByTestId('submit-crop'));
    await waitFor(() =>
      expect(createFieldCrop).toHaveBeenCalledWith(
        {
          field_id: 3,
          crop_id: 9,
          zone_id: 9,
          planted_at: '2026-04-01',
          expected_harvest_at: '2026-08-01',
          status: 'planted',
          notes: 'notes',
        },
        'token',
      ),
    );
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/crop-detail',
      params: { id: '3' },
    });
  });

  it('validates dates before sending a create request', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('draft-valid'));
    fireEvent.press(screen.getByTestId('draft-invalid'));
    fireEvent.press(screen.getByTestId('submit-crop'));
    expect(
      await screen.findByText('settings.manageCrops.errors.invalidDate'),
    ).toBeTruthy();
    expect(createFieldCrop).not.toHaveBeenCalled();
  });

  it('updates an existing crop and returns to crop detail', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('edit-crop-21'));
    fireEvent.press(screen.getByTestId('submit-crop'));

    await waitFor(() =>
      expect(updateFieldCrop).toHaveBeenCalledWith(
        21,
        {
          crop_id: 9,
          planted_at: '2026-03-01',
          expected_harvest_at: '2026-07-01',
          notes: 'old notes',
        },
        'token',
      ),
    );
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/crop-detail',
      params: { id: '3' },
    });
  });

  it('uses a crop recommendation and a zone from array route params', async () => {
    mockedParams.mockReturnValue({
      id: '3',
      cropName: ['Tomàquet', 'Ignored'],
      zoneId: ['9', '10'],
    });
    (suggestFaoCrops as jest.Mock).mockResolvedValue([
      { fao_id: '0356', name: 'Tomàquet' },
      { fao_id: '0012', name: 'Ceba' },
    ]);

    render(<ManageFieldCropsScreen />);

    await waitFor(() =>
      expect(suggestFaoCrops).toHaveBeenCalledWith('Tomàquet', 'token', 'en'),
    );
    expect(await screen.findByTestId('selected-crop-state')).toHaveTextContent(
      'Tomàquet:0356:9',
    );
  });

  it('debounces FAO search and displays its suggestions', async () => {
    (suggestFaoCrops as jest.Mock).mockResolvedValue([
      { fao_id: '0012', name: 'Ceba' },
      { fao_id: '0356', name: 'Tomàquet cherry' },
    ]);
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    jest.useFakeTimers();
    fireEvent.press(screen.getByTestId('search-recommended-crop'));

    await act(async () => {
      await jest.advanceTimersByTimeAsync(300);
    });

    expect(suggestFaoCrops).toHaveBeenCalledWith('Tomàquet', 'token', 'en');
    await waitFor(() =>
      expect(screen.getByTestId('available-crop-state')).toHaveTextContent(
        'Ceba|Tomàquet cherry',
      ),
    );
    jest.useRealTimers();
  });

  it('reloads the catalogue when the crop search is cleared', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('clear-crop-search'));

    await waitFor(() =>
      expect(listFaoCrops).toHaveBeenLastCalledWith('token', 'en', 0, 50, ''),
    );
  });

  it('shows a search failure when reloading the catalogue fails', async () => {
    (listFaoCrops as jest.Mock)
      .mockResolvedValueOnce([{ id: 9, fao_id: '0356', name: 'Tomàquet' }])
      .mockRejectedValueOnce(new Error('catalogue failed'));
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('clear-crop-search'));

    expect(await screen.findByText('catalogue failed')).toBeTruthy();
  });

  it('shows the no-free-zone error instead of creating another crop there', async () => {
    (queryClient.query as jest.Mock).mockResolvedValue([
      { id: 21, field_id: 3, zone_id: 9, crop_id: 2, crop_name: 'Ceba' },
    ]);
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('draft-valid'));
    fireEvent.press(screen.getByTestId('submit-crop'));

    expect(
      await screen.findByText('settings.manageCrops.noFreeZone'),
    ).toBeTruthy();
    expect(createFieldCrop).not.toHaveBeenCalled();
  });

  it('uses the translated add error when the request rejects without an Error', async () => {
    (createFieldCrop as jest.Mock).mockRejectedValue('request failed');
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('draft-valid'));
    fireEvent.press(screen.getByTestId('submit-crop'));

    expect(
      await screen.findByText('settings.manageCrops.errors.addFailed'),
    ).toBeTruthy();
  });

  it('reports invalid field ids without loading data', async () => {
    mockedParams.mockReturnValue({ id: 'invalid' });
    render(<ManageFieldCropsScreen />);
    expect(await screen.findByText('settings.errors.invalidId')).toBeTruthy();
    expect(getAuth).not.toHaveBeenCalled();
  });

  it('shows an authentication error when no access token is stored', async () => {
    (getAuth as jest.Mock).mockResolvedValue(null);
    render(<ManageFieldCropsScreen />);
    expect(await screen.findByText('errors.noSession')).toBeTruthy();
    expect(listFaoCrops).not.toHaveBeenCalled();
  });

  it('rolls back an optimistic add when the API fails', async () => {
    (createFieldCrop as jest.Mock).mockRejectedValue(
      new Error('create failed'),
    );
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('draft-valid'));
    fireEvent.press(screen.getByTestId('submit-crop'));
    expect(await screen.findByText('create failed')).toBeTruthy();
    expect(screen.getByTestId('existing-crop-state')).toHaveTextContent('Ceba');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('loads the next catalog page and appends the results', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      id: index + 1,
      name: `Crop ${index + 1}`,
    }));
    (listFaoCrops as jest.Mock)
      .mockResolvedValueOnce(firstPage)
      .mockResolvedValueOnce([{ id: 51, name: 'Crop 51' }]);
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('load-next-page'));
    await waitFor(() =>
      expect(listFaoCrops).toHaveBeenLastCalledWith('token', 'en', 50, 50),
    );
  });

  it('stops pagination and displays an error when the next page fails', async () => {
    const firstPage = Array.from({ length: 50 }, (_, index) => ({
      id: index + 1,
      name: `Crop ${index + 1}`,
    }));
    (listFaoCrops as jest.Mock)
      .mockResolvedValueOnce(firstPage)
      .mockRejectedValueOnce(new Error('page failed'));
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('load-next-page'));
    expect(await screen.findByText('page failed')).toBeTruthy();
  });

  it('returns to crop detail from the back control', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByText('settings.manageCrops.back'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/crop-detail',
      params: { id: '3' },
    });
  });

  it('reopens the crop form from its collapsed state', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(screen.getByTestId('collapse-form'));
    fireEvent.press(screen.getByTestId('show-crop-form'));
    expect(screen.getByTestId('collapse-form')).toBeTruthy();
  });

  it('optimistically removes a crop and restores it after a delete failure', async () => {
    (deleteFieldCrop as jest.Mock).mockRejectedValue(
      new Error('delete failed'),
    );
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(
      screen.getByRole('button', { name: 'settings.manageCrops.removeCrop' }),
    );
    expect(await screen.findByText('delete failed')).toBeTruthy();
    expect(screen.getAllByText('Ceba').length).toBeGreaterThan(0);
  });

  it('removes a crop after the delete request succeeds', async () => {
    render(<ManageFieldCropsScreen />);
    await screen.findAllByText('Ceba');
    fireEvent.press(
      screen.getByRole('button', { name: 'settings.manageCrops.removeCrop' }),
    );

    await waitFor(() =>
      expect(deleteFieldCrop).toHaveBeenCalledWith(21, 'token'),
    );
    expect(screen.queryByText('Ceba')).toBeNull();
  });
});
