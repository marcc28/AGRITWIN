import React from 'react';

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import EditFieldScreen from '../../../src/app/edit-field';
import {
  createDevice,
  deleteDevice,
  getField,
  updateDevice,
  updateField,
  reverseGeocodeLocation,
} from '../../../src/services/api';
import { clearAuth, getAuth } from '../../../src/services/auth';
import { getFieldCrops } from '../../../src/services/api_fieldCrops';
import { getCrops } from '../../../src/services/api_crops';
import { router } from 'expo-router';
import { queryClient } from '../../../src/services/queryClient';
import { queryKeys } from '../../../src/services/queryKeys';

jest.mock('react-i18next', () => {
  const t = (key: string) => key;
  return { useTranslation: () => ({ t }) };
});

const mockUseLocalSearchParams = jest.fn((): { id: string; from?: string } => ({
  id: '3',
}));
const mockIsAuthError = jest.fn((_error?: unknown) => false);

jest.mock('../../../src/components/field-location/MapCanvas', () => {
  const { View, Text, Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return function MockMap({
    boundary = [],
    onBoundaryChange,
    readOnly,
    contextBoundary = [],
    sections = [],
  }: {
    boundary?: { lat: number; lon: number }[];
    onBoundaryChange?: (p: { lat: number; lon: number }[]) => void;
    readOnly?: boolean;
    contextBoundary?: { lat: number; lon: number }[];
    sections?: { lat: number; lon: number }[][];
  }) {
    const ring = [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 0.001 },
      { lat: 0.001, lon: 0.001 },
      { lat: 0.001, lon: 0 },
    ];
    return (
      <View>
        <Text>Stored boundary: {boundary.length}</Text>
        <Text>Fixed boundary: {contextBoundary.length}</Text>
        <Text>Other zones: {sections.length}</Text>
        <Pressable
          disabled={readOnly}
          onPress={() =>
            onBoundaryChange?.([...boundary, ring[boundary.length % 4]])
          }
        >
          <Text>Add boundary corner</Text>
        </Pressable>
      </View>
    );
  };
});

// The screen runs this callback when it comes into focus. The tests keep it to
// simulate coming back from another screen.
let mockFocusCallback: (() => void | (() => void)) | undefined;

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
    push: jest.fn(),
  },
  useFocusEffect: (callback: () => void | (() => void)) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    mockFocusCallback = callback;
    useEffect(callback, [callback]);
  },
  useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

jest.mock('../../../src/services/api', () => ({
  getField: jest.fn(),
  reverseGeocodeLocation: jest.fn(),
  updateField: jest.fn(),
  createDevice: jest.fn(),
  updateDevice: jest.fn(),
  deleteDevice: jest.fn(),
  isAuthError: (error?: unknown) => mockIsAuthError(error),
}));

jest.mock('../../../src/services/auth', () => ({
  clearAuth: jest.fn(),
  getAuth: jest.fn(async () => ({ token: 'token' })),
}));

jest.mock('../../../src/services/api_fieldCrops', () => ({
  getFieldCrops: jest.fn(async () => []),
}));

jest.mock('../../../src/services/api_crops', () => ({
  getCrops: jest.fn(async () => []),
}));

jest.mock('../../../src/services/currentField', () => ({
  getCurrentField: jest.fn(async () => ({ id: 3, name: 'Hort' })),
  setCurrentField: jest.fn(),
}));

jest.mock('../../../src/services/fieldPhoto', () => ({
  getFieldPhotoIndex: jest.fn(async () => 1),
  setFieldPhotoIndex: jest.fn(),
}));

jest.mock('../../../src/components/DateField', () => ({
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
      accessibilityLabel: placeholder,
    });
  },
}));

const mockedGetField = getField as jest.MockedFunction<typeof getField>;
const mockedUpdateField = updateField as jest.MockedFunction<
  typeof updateField
>;
const mockedCreateDevice = createDevice as jest.MockedFunction<
  typeof createDevice
>;
const mockedUpdateDevice = updateDevice as jest.MockedFunction<
  typeof updateDevice
>;
const mockedDeleteDevice = deleteDevice as jest.MockedFunction<
  typeof deleteDevice
>;
const mockedGetFieldCrops = getFieldCrops as jest.MockedFunction<
  typeof getFieldCrops
>;
const mockedGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const mockedGetCrops = getCrops as jest.MockedFunction<typeof getCrops>;

function goToStep(target: number) {
  const current =
    screen.getByRole('progressbar').props.accessibilityValue.now - 1;
  for (let index = current; index < target; index++)
    fireEvent.press(screen.getByText('settings.fieldForm.next'));
  for (let index = current; index > target; index--)
    fireEvent.press(screen.getByText('settings.fieldForm.previous'));
}

function onStep<T>(step: number, find: () => T): T {
  goToStep(step);
  return find();
}

describe('EditFieldScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseLocalSearchParams.mockReturnValue({ id: '3' });
    mockIsAuthError.mockReturnValue(false);
    jest.mocked(reverseGeocodeLocation).mockResolvedValue({
      lat: 0.0005,
      lon: 0.0005,
      label: 'Updated field address',
    });
    mockedGetAuth.mockResolvedValue({
      token: 'token',
      refreshToken: null,
      username: 'ainhoa',
    });
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Hort',
      location: 'Andorra',
      field_type: 'home_garden',
      soil_type: 'loam',
      size_m2: 40,
      device_count: 1,
      devices: [
        {
          id: 'dev-1',
          battery_status: true,
          brand: 'ESP32',
          serial_number: 'SN-1',
        },
      ],
    });
    mockedGetFieldCrops.mockResolvedValue([]);
    mockedGetCrops.mockResolvedValue([
      {
        id: 4,
        name: 'Ceba',
        scientific_name: 'Allium cepa',
        category: 'vegetable',
      },
      {
        id: 5,
        name: 'Tomàquet',
        scientific_name: 'Solanum lycopersicum',
        category: 'vegetable',
      },
    ]);
  });

  it('loads the garden to edit', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );

    await waitFor(
      () => {
        expect(onStep(0, () => screen.getByDisplayValue('Hort'))).toBeTruthy();
      },
      { timeout: 10000 },
    );
    expect(onStep(1, () => screen.getByDisplayValue('Andorra'))).toBeTruthy();
  });

  it('reuses prefetched data without repeating server requests', async () => {
    queryClient.setQueryData(queryKeys.fieldDetail(3), await mockedGetField(3));
    queryClient.setQueryData(queryKeys.fieldCrops(3), []);
    queryClient.setQueryData(
      queryKeys.cropCatalog,
      await mockedGetCrops(0, 100, 'token'),
    );
    jest.clearAllMocks();

    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );

    expect(screen.getByDisplayValue('Hort')).toBeTruthy();
    expect(mockedGetField).not.toHaveBeenCalled();
    expect(mockedGetFieldCrops).not.toHaveBeenCalled();
    expect(mockedGetCrops).not.toHaveBeenCalled();
  });

  it('refreshes devices without overwriting the edited name, area or display unit', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    fireEvent.changeText(
      screen.getByDisplayValue('Hort'),
      'Unsaved field name',
    );
    goToStep(2);
    fireEvent.changeText(screen.getByDisplayValue('40'), '20000');
    fireEvent.press(screen.getByText('settings.createField.areaUnits.ha'));

    await act(async () => {
      queryClient.setQueryData(queryKeys.fieldDetail(3), {
        ...queryClient.getQueryData<Awaited<ReturnType<typeof getField>>>(
          queryKeys.fieldDetail(3),
        ),
        name: 'Server name',
        size_m2: 7,
        devices: [{ id: 'new-device', battery_status: true }],
      });
    });

    expect(screen.getByDisplayValue('2')).toBeTruthy();
    expect(
      onStep(0, () => screen.getByDisplayValue('Unsaved field name')),
    ).toBeTruthy();
    expect(onStep(4, () => screen.getByText('new-device'))).toBeTruthy();
  });

  it('saves the garden', async () => {
    mockedUpdateField.mockResolvedValue({
      id: 3,
      name: 'Hort nou',
      location: 'Andorra',
      field_type: 'home_garden',
      soil_type: 'loam',
      size_m2: 40,
      device_count: 0,
    });

    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(0, () => screen.getByDisplayValue('Hort'))).toBeTruthy();
    });
    fireEvent.changeText(
      onStep(0, () => screen.getByDisplayValue('Hort')),
      'Hort nou',
    );
    fireEvent.press(onStep(4, () => screen.getByText('settings.accept')));

    await waitFor(() => {
      expect(mockedUpdateField).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ name: 'Hort nou' }),
      );
      expect(router.replace).toHaveBeenCalledWith({
        pathname: '/field-detail',
        params: { id: '3' },
      });
    });
  });

  it('rejects an empty name', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(0, () => screen.getByDisplayValue('Hort'))).toBeTruthy();
    });
    fireEvent.changeText(
      onStep(0, () => screen.getByDisplayValue('Hort')),
      '  ',
    );
    fireEvent.press(screen.getByText('settings.fieldForm.next'));
    expect(screen.getByText('settings.errors.nameRequired')).toBeTruthy();
  });

  it('goes back without saving', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('settings.cancel'))).toBeTruthy();
    });
    fireEvent.press(screen.getByText('settings.cancel'));
    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/field-detail',
      params: { id: '3' },
    });
  });

  it('goes back to the field selection', async () => {
    mockUseLocalSearchParams.mockReturnValue({
      id: '3',
      from: 'field-selection',
    });
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('settings.cancel'))).toBeTruthy();
    });
    fireEvent.press(onStep(4, () => screen.getAllByText('settings.cancel'))[0]);
    expect(router.replace).toHaveBeenCalledWith('/field-selection');
  });

  it('rejects an invalid size', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(2, () => screen.getByDisplayValue('40'))).toBeTruthy();
    });
    fireEvent.changeText(
      onStep(2, () => screen.getByDisplayValue('40')),
      'nope',
    );
    fireEvent.press(screen.getByText('settings.fieldForm.next'));
    expect(screen.getByText('settings.errors.sizeNumber')).toBeTruthy();
  });

  it('shows the linked devices and a button to add another one', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    });
    expect(onStep(4, () => screen.getByText('ESP32 · SN-1'))).toBeTruthy();
    expect(
      onStep(4, () => screen.getByText('addDevice.section.title')),
    ).toBeTruthy();

    fireEvent.press(onStep(4, () => screen.getByTestId('field-devices-add')));

    expect(router.push).toHaveBeenCalledWith({
      pathname: '/add-device',
      params: { id: '3', from: 'edit-field' },
    });
  });

  it('shows the new boards when the user comes back from adding one', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    });
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Hort',
      location: 'Andorra',
      field_type: 'home_garden',
      soil_type: 'loam',
      size_m2: 40,
      device_count: 2,
      devices: [
        { id: 'dev-1', battery_status: true },
        { id: 'dev-2', battery_status: false },
      ],
    });

    await act(async () => {
      mockFocusCallback?.();
    });

    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-2'))).toBeTruthy();
    });
    expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
  });

  it('keeps the list when it cannot be refreshed', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    });
    mockedGetField.mockRejectedValue(new Error('offline'));

    await act(async () => {
      mockFocusCallback?.();
    });

    expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    expect(screen.queryByText('offline')).toBeNull();
  });

  it('does not refresh the list on the first focus', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    });

    expect(mockedGetField).toHaveBeenCalledTimes(1);
  });

  it('saves the garden without touching its devices', async () => {
    mockedUpdateField.mockResolvedValue({
      id: 3,
      name: 'Hort',
      location: 'Andorra',
      field_type: 'home_garden',
      soil_type: 'loam',
      size_m2: 40,
      device_count: 1,
    });

    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(4, () => screen.getByText('dev-1'))).toBeTruthy();
    });
    fireEvent.press(onStep(4, () => screen.getByText('settings.accept')));

    await waitFor(() => {
      expect(mockedUpdateField).toHaveBeenCalled();
    });
    expect(mockedUpdateDevice).not.toHaveBeenCalled();
    expect(mockedCreateDevice).not.toHaveBeenCalled();
  });

  it('says there are no devices and still offers to add one', async () => {
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Hort',
      location: 'Andorra',
      field_type: 'home_garden',
      soil_type: 'loam',
      size_m2: 40,
      device_count: 0,
      devices: [],
    });
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(0, () => screen.getByDisplayValue('Hort'))).toBeTruthy();
    });
    expect(
      onStep(4, () => screen.getByTestId('field-devices-section-empty')),
    ).toBeTruthy();
    expect(
      onStep(4, () => screen.getByTestId('field-devices-add')),
    ).toBeTruthy();
  });

  it('removes an existing Arduino', async () => {
    mockedDeleteDevice.mockResolvedValue(undefined);
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(
        onStep(4, () => screen.getByText('settings.createField.removeDevice')),
      ).toBeTruthy();
    });
    fireEvent.press(
      onStep(4, () => screen.getByText('settings.createField.removeDevice')),
    );
    await waitFor(() => {
      expect(mockedDeleteDevice).toHaveBeenCalledWith(3, 'dev-1');
    });
  });

  it('shows when removing a device fails', async () => {
    mockedDeleteDevice.mockRejectedValue(new Error('cannot delete'));
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(
        onStep(4, () => screen.getByText('settings.createField.removeDevice')),
      ).toBeTruthy();
    });
    fireEvent.press(
      onStep(4, () => screen.getByText('settings.createField.removeDevice')),
    );
    await waitFor(() => {
      expect(screen.getByText('cannot delete')).toBeTruthy();
    });
  });

  it('shows when saving fails', async () => {
    mockedUpdateField.mockRejectedValue(new Error('cannot save'));
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(onStep(0, () => screen.getByDisplayValue('Hort'))).toBeTruthy();
    });
    fireEvent.press(onStep(4, () => screen.getByText('settings.accept')));
    await waitFor(() => {
      expect(screen.getByText('cannot save')).toBeTruthy();
    });
  });

  it('redirects when loading the garden is unauthorized', async () => {
    mockIsAuthError.mockReturnValue(true);
    mockedGetField.mockRejectedValue(new Error('Not authenticated'));
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(clearAuth).toHaveBeenCalled();
      expect(router.replace).toHaveBeenCalledWith('/auth/login');
    });
  });

  it('shows an invalid id', async () => {
    mockUseLocalSearchParams.mockReturnValue({ id: 'nope' });
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(screen.getByText('settings.errors.invalidId')).toBeTruthy();
    });
    mockedGetField.mockClear();

    await act(async () => {
      mockFocusCallback?.();
    });
    expect(mockedGetField).not.toHaveBeenCalled();
  });

  it('shows when the garden cannot be loaded', async () => {
    mockedGetField.mockRejectedValue(new Error('missing garden'));
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await waitFor(() => {
      expect(screen.getByText('missing garden')).toBeTruthy();
    });
  });
});

describe('Editing field geometry', () => {
  const border = [
    { lat: 0, lon: 0 },
    { lat: 0, lon: 0.001 },
    { lat: 0.001, lon: 0.001 },
    { lat: 0.001, lon: 0 },
  ];
  beforeEach(() => {
    jest.clearAllMocks();
    mockUseLocalSearchParams.mockReturnValue({ id: '3' });
    mockIsAuthError.mockReturnValue(false);
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Field',
      location: 'Field road',
      field_type: 'open_field',
      soil_type: 'loam',
      size_m2: 12364.35,
      boundary: border,
      excluded_zones: [],
      devices: [],
      device_count: 0,
    });
    mockedGetFieldCrops.mockResolvedValue([]);
    mockedGetCrops.mockResolvedValue([]);
    jest.mocked(reverseGeocodeLocation).mockResolvedValue({
      lat: 0.0005,
      lon: 0.0005,
      label: 'Updated field address',
    });
    mockedUpdateField.mockResolvedValue({
      id: 3,
      name: 'Field',
      location: 'Field road',
      field_type: 'open_field',
      soil_type: 'loam',
      size_m2: 12364.35,
      device_count: 0,
    });
  });
  it('uses the fourth step to show all zones and edit them against the fixed field outline', async () => {
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Field',
      location: 'Field road',
      field_type: 'open_field',
      soil_type: 'loam',
      size_m2: 12364.35,
      boundary: border,
      excluded_zones: [],
      sections: [
        { name: 'Zone 1', points: border.slice(0, 3) },
        { name: 'Zone 2', points: border.slice(1, 4) },
      ],
      devices: [],
      device_count: 0,
    });
    render(<EditFieldScreen />);
    await waitFor(
      () => expect(screen.getByDisplayValue('Field')).toBeTruthy(),
      { timeout: 5000 },
    );
    goToStep(3);
    expect(
      screen.getByText('settings.fieldForm.steps.zones.title'),
    ).toBeTruthy();
    expect(screen.queryByText('settings.manageCrops.title')).toBeNull();
    expect(screen.queryByText('settings.fieldExtras.addZone')).toBeNull();
    expect(screen.getAllByText('settings.fieldExtras.editZone')).toHaveLength(
      2,
    );
    expect(screen.getByText('Fixed boundary: 4')).toBeTruthy();
    expect(screen.getByText('Other zones: 2')).toBeTruthy();
    fireEvent.press(screen.getAllByText('settings.fieldExtras.editZone')[0]);
    expect(screen.getByText('Stored boundary: 3')).toBeTruthy();
  });
  it('changes display units and saves the canonical area with its boundary', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await onStep(2, () => screen.findByDisplayValue('12364.35'));
    fireEvent.press(
      onStep(2, () => screen.getByText('settings.createField.areaUnits.ha')),
    );
    expect(onStep(2, () => screen.getByDisplayValue('1.236435'))).toHaveProp(
      'editable',
      false,
    );
    fireEvent.press(onStep(4, () => screen.getByText('settings.accept')));
    await waitFor(() =>
      expect(mockedUpdateField).toHaveBeenCalledWith(
        3,
        expect.objectContaining({
          size_m2: 12364.35,
          boundary: border,
          excluded_zones: [],
        }),
      ),
    );
  });
  it('opens the stored outline for editing and can close it without saving', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await onStep(0, () => screen.findByDisplayValue('Field'));
    fireEvent.press(
      onStep(2, () => screen.getByText('settings.createField.boundary.edit')),
    );
    expect(screen.getByText('Stored boundary: 4')).toBeTruthy();
    expect(
      screen.getByText('settings.createField.boundary.confirm'),
    ).toBeTruthy();
    fireEvent.press(screen.getByText('settings.createField.map.cancel'));
    expect(mockedUpdateField).not.toHaveBeenCalled();
  });
  it('can cancel an outline change without losing the saved area', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await onStep(2, () => screen.findByDisplayValue('12364.35'));
    fireEvent.press(
      onStep(2, () => screen.getByText('settings.createField.boundary.edit')),
    );
    expect(screen.getByText('Stored boundary: 4')).toBeTruthy();
    fireEvent.press(screen.getByText('Add boundary corner'));
    fireEvent.press(screen.getByText('settings.createField.map.cancel'));
    expect(onStep(2, () => screen.getByDisplayValue('12364.35'))).toBeTruthy();
    expect(mockedUpdateField).not.toHaveBeenCalled();
  });
  it('keeps an open field area calculated from its corners', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    const area = await onStep(2, () =>
      screen.findByLabelText('settings.createField.areaLabel'),
    );
    expect(area).toHaveProp('editable', false);
    expect(
      screen.queryByText('settings.createField.boundary.remove'),
    ).toBeNull();
    expect(area).toHaveProp('value', '12364.35');
  });
  it('asks for the corners before saving an open field that has none', async () => {
    mockedGetField.mockResolvedValue({
      id: 3,
      name: 'Field',
      location: 'Field road',
      field_type: 'open_field',
      soil_type: 'loam',
      size_m2: 25,
      boundary: null,
      excluded_zones: [],
      devices: [],
      device_count: 0,
    });
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    goToStep(2);
    fireEvent.press(screen.getByText('settings.fieldForm.next'));
    expect(
      screen.getAllByText('settings.createField.boundary.required').length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText('settings.createField.boundary.confirm'),
    ).toBeTruthy();
    expect(mockedUpdateField).not.toHaveBeenCalled();
  });
  it('replaces a boundary only after a valid outline is confirmed', async () => {
    render(<EditFieldScreen />);
    await act(async () => {
      await Promise.resolve();
    });
    await waitFor(() =>
      expect(screen.queryByText('settings.loading')).toBeNull(),
    );
    await onStep(2, () => screen.findByDisplayValue('12364.35'));
    fireEvent.press(
      onStep(2, () => screen.getByText('settings.createField.boundary.edit')),
    );
    fireEvent.press(screen.getByText('settings.createField.boundary.confirm'));
    await waitFor(() =>
      expect(
        onStep(1, () => screen.getByDisplayValue('Updated field address')),
      ).toBeTruthy(),
    );
    fireEvent.press(onStep(4, () => screen.getByText('settings.accept')));
    await waitFor(() =>
      expect(mockedUpdateField).toHaveBeenCalledWith(
        3,
        expect.objectContaining({
          boundary: border,
          size_m2: 12364.35,
        }),
      ),
    );
  });
});
