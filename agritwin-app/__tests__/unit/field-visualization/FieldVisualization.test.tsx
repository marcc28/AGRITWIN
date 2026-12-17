import React from 'react';
import { Platform } from 'react-native';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import FieldVisualization from '@/field-visualization/FieldVisualization';
import { getField } from '@/services/api';
import { getCropById } from '@/services/api_crops';
import { getFieldCrops, getFieldZones } from '@/services/api_fieldCrops';
import { getAuth } from '@/services/auth';
import supports3D from '@/field-visualization/supports3D';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/services/api', () => ({ getField: jest.fn() }));
jest.mock('@/services/api_crops', () => ({ getCropById: jest.fn() }));
jest.mock('@/services/api_fieldCrops', () => ({
  getFieldCrops: jest.fn(),
  getFieldZones: jest.fn(),
}));
jest.mock('@/services/auth', () => ({ getAuth: jest.fn() }));
let mockSceneActive = true;
jest.mock('@/hooks/use-scene-active', () => ({
  useSceneActive: () => mockSceneActive,
}));
jest.mock('@/field-visualization/supports3D', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@/field-visualization/FieldCanvas', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  return ({
    field,
    quality,
    wind,
    selectedZoneId,
    onSelectZone,
    onSelectPlant,
    onSlow,
  }: {
    field: { name: string; zones: { id: string; name: string }[] };
    quality: string;
    wind: boolean;
    selectedZoneId: string | null;
    onSelectZone: (zone: unknown) => void;
    onSelectPlant: (zone: unknown, index: number) => void;
    onSlow: () => void;
  }) => (
    <View>
      <Text testID="scene">{`${field.name}:${quality}:${wind}:${selectedZoneId ?? ''}`}</Text>
      <Pressable
        testID="scene-zone"
        onPress={() => onSelectZone(field.zones[0])}
      />
      <Pressable
        testID="scene-plant"
        onPress={() => onSelectPlant(field.zones[0], 2)}
      />
      <Pressable testID="scene-slow" onPress={onSlow} />
    </View>
  );
});
jest.mock('@/field-visualization/FieldFallback', () => {
  const { Text } = jest.requireActual('react-native');
  return ({ message }: { message: string }) => (
    <Text testID="fallback">{message}</Text>
  );
});

const boundary = [
  { lat: 41, lon: 2 },
  { lat: 41, lon: 2.001 },
  { lat: 41.001, lon: 2.001 },
  { lat: 41.001, lon: 2 },
];
const field = { id: 8, name: 'Hort', boundary, excluded_zones: [] };
const zone = {
  id: 11,
  field_id: 8,
  name: 'North',
  points: boundary,
  is_virtual: false,
};
const assignment = {
  id: 19,
  field_id: 8,
  zone_id: 11,
  crop_id: 3,
  crop_name: 'Tomate',
  field_name: 'Hort',
  status: 'planted',
};
const crop = {
  id: 3,
  name: 'Tomate',
  scientific_name: 'Solanum lycopersicum',
  category: '',
  fao_id: '0356',
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSceneActive = true;
  (supports3D as jest.Mock).mockReturnValue(true);
  (getAuth as jest.Mock).mockResolvedValue({ token: 'test-token' });
  (getField as jest.Mock).mockResolvedValue(field);
  (getFieldZones as jest.Mock).mockResolvedValue([zone]);
  (getFieldCrops as jest.Mock).mockResolvedValue([assignment]);
  (getCropById as jest.Mock).mockResolvedValue(crop);
});

test('loads only current planted crops and shows their zone and species', async () => {
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('scene')).toBeTruthy());
  expect(getFieldCrops).toHaveBeenCalledWith(0, 100, 'test-token', {
    field_id: 8,
    status: 'planted',
  });
  expect(screen.getByText('field3d.title · Hort')).toBeTruthy();
  expect(screen.queryByText('field3d.zones')).toBeNull();
  fireEvent.press(screen.getByTestId('scene-zone'));
  expect(screen.getByText('Hort:high:false:11')).toBeTruthy();
  fireEvent.press(
    screen.getByRole('button', { name: 'field3d.wind: field3d.off' }),
  );
  expect(screen.getByText('Hort:high:true:11')).toBeTruthy();
  fireEvent.press(
    screen.getByRole('button', {
      name: 'field3d.quality: field3d.qualityHigh',
    }),
  );
  expect(screen.getByText('Hort:low:true:11')).toBeTruthy();
});

test('shows the polygon fallback when WebGL is unavailable', async () => {
  (supports3D as jest.Mock).mockReturnValue(false);
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('fallback')).toBeTruthy());
  expect(screen.queryByTestId('scene')).toBeNull();
});

test('shows a loading error rather than a misleading field', async () => {
  (getField as jest.Mock).mockRejectedValue(new Error('Network failed'));
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() =>
    expect(screen.getByText('field3d.loadError')).toBeTruthy(),
  );
  expect(screen.queryByTestId('scene')).toBeNull();
});

test('says a home garden has no 3D view', async () => {
  (getField as jest.Mock).mockResolvedValue({
    ...field,
    field_type: 'home_garden',
    boundary: null,
  });
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() =>
    expect(screen.getByText('field3d.homeGarden')).toBeTruthy(),
  );
});

test('does not invent a field when no boundary was recorded', async () => {
  (getField as jest.Mock).mockResolvedValue({ ...field, boundary: null });
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() =>
    expect(screen.getByText('field3d.noGeometry')).toBeTruthy(),
  );
});

test('allows inspecting the current crop and adjusting the scene', async () => {
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('scene')).toBeTruthy());
  fireEvent.press(screen.getByTestId('scene-zone'));
  expect(screen.getByText('Hort:high:false:11')).toBeTruthy();
  fireEvent.press(screen.getByTestId('scene-plant'));
  expect(screen.getByText(/field3d.plant 3/)).toBeTruthy();
  fireEvent.press(screen.getByRole('button', { name: 'field3d.rotateLeft' }));
  fireEvent.press(screen.getByRole('button', { name: 'field3d.rotateRight' }));
  fireEvent.press(screen.getByRole('button', { name: 'field3d.zoomIn' }));
  fireEvent.press(screen.getByRole('button', { name: 'field3d.zoomOut' }));
  fireEvent.press(screen.getByTestId('scene-slow'));
  expect(screen.getByText('Hort:low:false:11')).toBeTruthy();
});

test('lights the zone chosen from the crops list', async () => {
  const onSelectZone = jest.fn();
  render(
    <FieldVisualization
      fieldId={8}
      selectedZoneId="11"
      onSelectZone={onSelectZone}
    />,
  );
  await waitFor(() =>
    expect(screen.getByText('Hort:high:false:11')).toBeTruthy(),
  );
  fireEvent.press(screen.getByTestId('scene-zone'));
  expect(onSelectZone).toHaveBeenCalledWith('11');
});

test('keeps the 3D view unmounted while its screen is in the background', async () => {
  mockSceneActive = false;
  render(<FieldVisualization fieldId={8} />);
  await waitFor(() =>
    expect(screen.getByText('field3d.title · Hort')).toBeTruthy(),
  );
  expect(screen.queryByTestId('scene')).toBeNull();
  expect(screen.getByTestId('field3d-paused')).toBeTruthy();
  expect(
    screen.getByRole('button', { name: 'field3d.rotateLeft' }),
  ).toBeTruthy();
});

test('starts Android in low quality and still lets the user raise it', async () => {
  const previous = Platform.OS;
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
  try {
    render(<FieldVisualization fieldId={8} />);
    await waitFor(() =>
      expect(screen.getByText('Hort:low:false:')).toBeTruthy(),
    );
    fireEvent.press(
      screen.getByRole('button', {
        name: 'field3d.quality: field3d.qualityLow',
      }),
    );
    expect(screen.getByText('Hort:high:false:')).toBeTruthy();
  } finally {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: previous,
    });
  }
});
