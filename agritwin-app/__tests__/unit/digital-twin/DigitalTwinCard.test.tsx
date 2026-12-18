import React from 'react';
import { Platform } from 'react-native';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import canRender3D from '@/digital-twin/canRender3D';
import { DigitalTwinCard } from '@/digital-twin/DigitalTwinCard';
import { TwinZonesCard } from '@/digital-twin/TwinZonesCard';
import {
  loadTwinData,
  type TwinData,
  type TwinDayView,
} from '@/digital-twin/twinForecast';
import type { TwinField } from '@/digital-twin/twinGeometry';
import { getField } from '@/services/api';
import { getCropById } from '@/services/api_crops';
import { getFieldCrops, getFieldZones } from '@/services/api_fieldCrops';
import { getAuth } from '@/services/auth';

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
jest.mock('@/digital-twin/canRender3D', () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock('@/digital-twin/twinForecast', () => ({
  ...jest.requireActual('@/digital-twin/twinForecast'),
  loadTwinData: jest.fn(),
}));

const mockCanvas = jest.fn();
jest.mock('@/digital-twin/TwinCanvas', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  return (props: {
    field: { zones: { id: string }[] };
    growth: Record<string, { kind: string; stage?: string } | null>;
    day: {
      offset: number;
      weather: { sky: string } | null;
      scene: { sky: string; night: boolean } | null;
    } | null;
    mode: string;
    onLabels: (labels: unknown[]) => void;
    animate: boolean;
    quality: string;
    angle: number;
    zoom: number;
    onSelectZone: (zone: unknown) => void;
    onSlow: () => void;
  }) => {
    mockCanvas(props);
    return (
      <View>
        <Text testID="canvas">
          {Object.values(props.growth)
            .map((entry) => entry?.stage ?? entry?.kind ?? 'empty')
            .join(',')}
        </Text>
        <Text testID="canvas-state">{`${props.animate}:${props.quality}`}</Text>
        <Text testID="canvas-day">
          {`${props.day?.offset}:${props.day?.weather?.sky ?? 'none'}`}
        </Text>
        <Text testID="canvas-scene">
          {`${props.day?.scene?.sky ?? 'none'}:${props.day?.scene?.night}`}
        </Text>
        <Pressable
          testID="canvas-zone"
          onPress={() => props.onSelectZone(props.field.zones[0])}
        />
        <Pressable testID="canvas-slow" onPress={props.onSlow} />
      </View>
    );
  };
});

function daysFromToday(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

const boundary = [
  { lat: 41, lon: 2 },
  { lat: 41, lon: 2.0008 },
  { lat: 41.0008, lon: 2.0008 },
  { lat: 41.0008, lon: 2 },
];
const zones = [
  {
    id: 11,
    field_id: 8,
    name: 'North',
    points: [
      { lat: 41.0004, lon: 2 },
      { lat: 41.0004, lon: 2.0008 },
      boundary[2],
      boundary[3],
    ],
    is_virtual: false,
  },
  {
    id: 12,
    field_id: 8,
    name: 'South',
    points: [
      boundary[0],
      boundary[1],
      { lat: 41.0004, lon: 2.0008 },
      { lat: 41.0004, lon: 2 },
    ],
    is_virtual: false,
  },
];
const tomato = {
  id: 19,
  field_id: 8,
  zone_id: 11,
  crop_id: 3,
  crop_name: 'Tomate',
  field_name: 'Hort',
  status: 'planted',
  planted_at: daysFromToday(-55),
  expected_harvest_at: daysFromToday(55),
};

beforeEach(() => {
  jest.clearAllMocks();
  mockSceneActive = true;
  (canRender3D as jest.Mock).mockReturnValue(true);
  (getAuth as jest.Mock).mockResolvedValue({ token: 'test-token' });
  (getField as jest.Mock).mockResolvedValue({
    id: 8,
    name: 'Hort',
    boundary,
    excluded_zones: [],
  });
  (getFieldZones as jest.Mock).mockResolvedValue(zones);
  (getFieldCrops as jest.Mock).mockResolvedValue([
    tomato,
    { ...tomato, id: 20, zone_id: 12, status: 'harvested' },
  ]);
  (getCropById as jest.Mock).mockResolvedValue({
    id: 3,
    name: 'Tomate',
    scientific_name: '',
    category: '',
    fao_id: '0356',
  });
  (loadTwinData as jest.Mock).mockResolvedValue(noData);
});

const noData: TwinData = {
  forecast: null,
  live: null,
  reading: null,
  source: null,
};
const skies = ['clear', 'clouds', 'rain', 'storm'];
const forecast = {
  field_id: 8,
  status: 'ok',
  simulated_data: false,
  days: skies.map((sky, offset) => ({
    date: daysFromToday(offset),
    temp_min_c: 14,
    temp_max_c: 30,
    rain_mm: sky === 'rain' ? 6 : 0,
    rain_probability_percent: 40,
    sky,
  })),
  zones: [11, 12].map((zoneId) => ({
    zone_id: zoneId,
    is_virtual: false,
    days: skies.map((_, offset) => ({
      date: daysFromToday(offset),
      soil_moisture_percent: 50 - offset * 10,
      water_stress: zoneId === 11 && offset >= 2 ? 0.6 : 0,
    })),
  })),
};

const withForecast = (values: Partial<TwinData> = {}): TwinData => ({
  forecast: forecast as TwinData['forecast'],
  live: null,
  reading: {
    moisture: 50,
    measuredAt: new Date(Date.now() - 12 * 60_000).toISOString(),
    simulated: true,
  },
  source: 'app',
  ...values,
});

async function renderWithForecast(
  values: Partial<TwinData> = {},
  variant: 'live' | 'forecast' = 'live',
) {
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast(values));
  render(<DigitalTwinCard fieldId={8} variant={variant} />);
  await waitFor(() =>
    expect(screen.getByTestId('canvas-day').props.children).toBe('0:clear'),
  );
}

test('shows every zone of the garden at its stage of today', async () => {
  render(
    <>
      <DigitalTwinCard fieldId={8} />
      <TwinZonesCard fieldId={8} />
    </>,
  );
  expect(screen.getByTestId('twin-loading')).toBeTruthy();
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());

  expect(getFieldCrops).toHaveBeenCalledWith(0, 100, 'test-token', {
    field_id: 8,
  });
  expect(getCropById).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId('canvas').props.children).toBe('growing,empty');
  expect(screen.getByText('twin.title')).toBeTruthy();
  expect(screen.getByText('North · Tomate')).toBeTruthy();
  expect(screen.getByText('twin.emptyZone')).toBeTruthy();
  expect(screen.getAllByText('twin.stages.seed')).toHaveLength(1);
});

test('opens the detail of a zone from the list', async () => {
  render(<TwinZonesCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());

  fireEvent.press(screen.getByTestId('twin-zone-11'));
  expect(screen.getByTestId('twin-detail')).toBeTruthy();
  expect(screen.getByText('twin.plantedOn')).toBeTruthy();
  expect(screen.getByText('twin.harvestOn')).toBeTruthy();
  expect(screen.queryByText('twin.overdue')).toBeNull();

  fireEvent.press(screen.getByTestId('twin-zone-11'));
  expect(screen.queryByTestId('twin-detail')).toBeNull();
});

test('explains crops without a date, overdue harvests and planned crops', async () => {
  (getFieldCrops as jest.Mock).mockResolvedValue([
    { ...tomato, planted_at: daysFromToday(-130), expected_harvest_at: null },
    {
      ...tomato,
      id: 20,
      zone_id: 12,
      status: 'planned',
      planted_at: daysFromToday(5),
    },
  ]);
  render(
    <>
      <DigitalTwinCard fieldId={8} />
      <TwinZonesCard fieldId={8} />
    </>,
  );
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());
  expect(screen.getByTestId('canvas').props.children).toBe('ready,planned');
  expect(screen.getByText('twin.planned')).toBeTruthy();
  fireEvent.press(screen.getByTestId('twin-zone-11'));
  expect(screen.getByText('twin.harvestEstimated')).toBeTruthy();
  expect(screen.getByText('twin.overdue')).toBeTruthy();
});

test('shows an adult plant with a notice when there is no planting date', async () => {
  (getFieldCrops as jest.Mock).mockResolvedValue([
    { ...tomato, planted_at: null },
  ]);
  render(
    <>
      <DigitalTwinCard fieldId={8} />
      <TwinZonesCard fieldId={8} />
    </>,
  );
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());
  expect(screen.getByTestId('canvas').props.children).toBe('noDate,empty');
  fireEvent.press(screen.getByTestId('twin-zone-11'));
  expect(screen.getAllByText('twin.noDate').length).toBeGreaterThan(0);
  expect(screen.getByText('twin.noDateHint')).toBeTruthy();
});

test('controls rotate, zoom and pause the scene and slow devices stop the animation', async () => {
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-card')).toBeTruthy());
  const last = () => mockCanvas.mock.calls.at(-1)[0];
  const startAngle = last().angle;

  fireEvent.press(screen.getByRole('button', { name: 'twin.rotateRight' }));
  expect(last().angle).toBeGreaterThan(startAngle);
  fireEvent.press(screen.getByRole('button', { name: 'twin.rotateLeft' }));
  expect(last().angle).toBeCloseTo(startAngle);
  fireEvent.press(screen.getByRole('button', { name: 'twin.zoomIn' }));
  expect(last().zoom).toBeGreaterThan(1);
  fireEvent.press(screen.getByRole('button', { name: 'twin.zoomOut' }));
  expect(last().zoom).toBeCloseTo(1.15);

  expect(screen.getByTestId('canvas-state').props.children).toBe('true:high');
  fireEvent.press(screen.getByRole('button', { name: 'twin.animationOff' }));
  expect(screen.getByTestId('canvas-state').props.children).toBe('false:high');
  fireEvent.press(screen.getByRole('button', { name: 'twin.animationOn' }));
  fireEvent.press(screen.getByTestId('canvas-slow'));
  expect(screen.getByTestId('canvas-state').props.children).toBe('false:low');
});

test('lists the zones without 3D when the device cannot draw it', async () => {
  (canRender3D as jest.Mock).mockReturnValue(false);
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-no-3d')).toBeTruthy());
  expect(screen.queryByTestId('canvas')).toBeNull();
  expect(screen.queryByTestId('twin-zone-11')).toBeNull();
});

test('says a home garden has no digital twin', async () => {
  (getField as jest.Mock).mockResolvedValue({
    id: 8,
    name: 'Hort',
    field_type: 'home_garden',
    boundary: null,
  });
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByText('twin.homeGarden')).toBeTruthy());
});

test('asks to draw the boundary when the garden has none', async () => {
  (getField as jest.Mock).mockResolvedValue({
    id: 8,
    name: 'Hort',
    boundary: null,
  });
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() =>
    expect(screen.getByTestId('twin-no-boundary')).toBeTruthy(),
  );
  expect(screen.getByText('twin.noBoundary')).toBeTruthy();
});

test('shows an error with a retry button', async () => {
  (getFieldZones as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-error')).toBeTruthy());
  fireEvent.press(screen.getByTestId('twin-retry'));
  await waitFor(() => expect(screen.getByTestId('twin-card')).toBeTruthy());
  expect(getFieldZones).toHaveBeenCalledTimes(2);
});

test('keeps drawing when one crop of the catalogue cannot be loaded', async () => {
  (getCropById as jest.Mock).mockRejectedValue(new Error('missing'));
  render(<TwinZonesCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());
  expect(screen.getByText('North · Tomate')).toBeTruthy();
});

test('moves the twin to a forecast day with its weather, soil and growth', async () => {
  await renderWithForecast();
  expect(loadTwinData).toHaveBeenCalledWith(
    expect.objectContaining({ id: 8 }),
    'test-token',
    'es',
  );
  expect(screen.getByTestId('twin-day-pill').props.children).toBe('twin.today');
  expect(screen.getByText('twin.forecastLine')).toBeTruthy();
  expect(screen.queryByTestId('twin-zone-11')).toBeNull();
  expect(screen.getByTestId('twin-forecast-open')).toBeTruthy();
  expect(screen.queryByTestId('twin-timeline')).toBeNull();
});

test('plays the next days on the forecast screen without a play button', async () => {
  await renderWithForecast({}, 'forecast');
  expect(screen.queryByRole('button', { name: 'twin.playDays' })).toBeNull();
  expect(screen.getByText('twin.forecastSubtitle')).toBeTruthy();
  const progress = () =>
    mockCanvas.mock.calls.at(-1)[0].growth['11'].progress as number;
  const today = progress();

  fireEvent.press(screen.getByTestId('twin-day-2'));
  expect(screen.getByTestId('canvas-day').props.children).toBe('2:rain');
  expect(screen.getByTestId('twin-day-pill').props.children).toMatch(
    /^twin\.dayAhead · /,
  );
  // Two warm days (factor 1.2 each) grow more than two calendar days.
  expect(progress() - today).toBeCloseTo((2 * 1.2) / 110, 5);
});

test('picks a day by dragging the slider or with accessibility actions', async () => {
  await renderWithForecast({}, 'forecast');
  const track = screen.getByTestId('twin-timeline');
  fireEvent(track, 'layout', { nativeEvent: { layout: { width: 300 } } });
  fireEvent(track, 'responderGrant', { nativeEvent: { locationX: 190 } });
  expect(screen.getByTestId('canvas-day').props.children).toBe('2:rain');
  fireEvent(track, 'responderMove', { nativeEvent: { locationX: 400 } });
  expect(screen.getByTestId('canvas-day').props.children).toBe('3:storm');
  fireEvent(track, 'accessibilityAction', {
    nativeEvent: { actionName: 'decrement' },
  });
  expect(screen.getByTestId('canvas-day').props.children).toBe('2:rain');
  fireEvent(track, 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  fireEvent(track, 'accessibilityAction', {
    nativeEvent: { actionName: 'increment' },
  });
  expect(screen.getByTestId('canvas-day').props.children).toBe('3:storm');
});

test('advances the forecast days on its own and then starts again', async () => {
  await renderWithForecast({}, 'forecast');
  jest.useFakeTimers();
  try {
    fireEvent.press(screen.getByTestId('twin-day-1'));
    for (const expected of ['2:rain', '3:storm', '0:clear', '1:clouds']) {
      act(() => jest.advanceTimersByTime(5000));
      expect(screen.getByTestId('canvas-day').props.children).toBe(expected);
    }
  } finally {
    jest.useRealTimers();
  }
});

test('works without forecast: calendar growth and no weather', async () => {
  render(<DigitalTwinCard fieldId={8} variant="forecast" />);
  await waitFor(() => expect(screen.getByTestId('twin-card')).toBeTruthy());
  fireEvent.press(screen.getByTestId('twin-day-3'));
  expect(screen.getByTestId('canvas-day').props.children).toBe('3:none');
  expect(screen.queryByTestId('twin-weather-badge')).toBeNull();
});

test('shows the garden live: weather of right now on today', async () => {
  await renderWithForecast({
    live: {
      sky: 'snow',
      temperature: 1.4,
      isDay: false,
      rainLastHourMm: 0.5,
      windSpeed: 4,
      observedAt: new Date().toISOString(),
    },
  });
  expect(screen.getByTestId('twin-day-pill').props.children).toBe('twin.live');
  expect(screen.getByTestId('canvas-scene').props.children).toBe('snow:true');
  expect(screen.getByText('twin.now')).toBeTruthy();
  expect(screen.getByText('twin.liveLine')).toBeTruthy();
  expect(screen.queryByTestId('twin-day-1')).toBeNull();
});

test('opens the twin full screen and closes it', async () => {
  await renderWithForecast();
  const inlineZoom = mockCanvas.mock.calls.at(-1)[0].zoom;
  fireEvent.press(screen.getByTestId('twin-expand'));
  expect(screen.getByTestId('twin-fullscreen')).toBeTruthy();
  expect(screen.getByText('twin.expandedHere')).toBeTruthy();
  expect(mockCanvas.mock.calls.at(-1)[0].zoom).toBeLessThanOrEqual(inlineZoom);

  fireEvent.press(screen.getByTestId('twin-close'));
  expect(screen.queryByTestId('twin-fullscreen')).toBeNull();
  expect(screen.queryByText('twin.expandedHere')).toBeNull();

  fireEvent.press(screen.getByTestId('twin-expand'));
  fireEvent.press(screen.getByTestId('twin-collapse'));
  expect(screen.queryByTestId('twin-fullscreen')).toBeNull();
});

test('needs a session to load the garden', async () => {
  (getAuth as jest.Mock).mockResolvedValue(null);
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-error')).toBeTruthy());
});

test('lists today moisture and the sensor reading under crops', async () => {
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast());
  render(<TwinZonesCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-zones')).toBeTruthy());
  expect(screen.getByTestId('twin-reading').props.children).toBe(
    'twin.readingSimulated',
  );
  expect(screen.getAllByText('50 %').length).toBeGreaterThan(0);
  expect(screen.queryByTestId('twin-thirsty-11')).toBeNull();
  fireEvent.press(screen.getByTestId('twin-zone-11'));
  expect(screen.getByText('twin.soilMoisture')).toBeTruthy();
});

test('unmounts the twin canvas while another tab is open', async () => {
  mockSceneActive = false;
  render(<DigitalTwinCard fieldId={8} />);
  await waitFor(() => expect(screen.getByTestId('twin-card')).toBeTruthy());
  expect(screen.queryByTestId('canvas')).toBeNull();
  expect(screen.getByTestId('twin-paused')).toBeTruthy();
});

test('starts the twin in low quality on Android', async () => {
  const previous = Platform.OS;
  Object.defineProperty(Platform, 'OS', {
    configurable: true,
    value: 'android',
  });
  try {
    render(<DigitalTwinCard fieldId={8} />);
    await waitFor(() =>
      expect(screen.getByTestId('canvas-state').props.children).toBe(
        'false:low',
      ),
    );
  } finally {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: previous,
    });
  }
});

// --------------------------------------------------
// WHAT-IF SCENARIO (#393): the twin plays the simulated days
// --------------------------------------------------

const SCENARIO_LENGTH = 7;

function scenario(field: TwinField): TwinDayView[] {
  return Array.from({ length: SCENARIO_LENGTH }, (_, offset) => ({
    offset,
    date: daysFromToday(offset),
    weather: {
      sky: offset === 3 ? 'rain' : 'clear',
      minC: 15,
      maxC: 28,
      rainMm: offset === 3 ? 6 : 0,
      rainProbability: offset === 3 ? 90 : 0,
      windSpeed: null,
    },
    live: null,
    scene: null,
    soil: Object.fromEntries(
      field.zones.map((zone) => [
        zone.id,
        { moisture: 60 - offset * 5, stress: offset > 4 ? 0.6 : 0 },
      ]),
    ),
  })) as TwinDayView[];
}

async function renderScenario() {
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast());
  render(
    <DigitalTwinCard fieldId={8} variant="forecast" scenarioDays={scenario} />,
  );
  await waitFor(() =>
    expect(screen.getByTestId('canvas-day').props.children).toBe('0:clear'),
  );
}

test('plays every day of the what-if answer, not only four', async () => {
  await renderScenario();
  expect(screen.getByText('twin.scenarioSubtitle')).toBeTruthy();
  expect(screen.getByTestId(`twin-day-${SCENARIO_LENGTH - 1}`)).toBeTruthy();
  expect(screen.queryByTestId(`twin-day-${SCENARIO_LENGTH}`)).toBeNull();
  // The scenario is not the live dashboard: no link to the forecast.
  expect(screen.queryByTestId('twin-forecast-open')).toBeNull();

  const soil = mockCanvas.mock.calls.at(-1)[0].day.soil;
  expect(Object.values(soil)[0]).toEqual({ moisture: 60, stress: 0 });
});

test('plays the answer once and stops on its last day', async () => {
  jest.useFakeTimers();
  try {
    await renderScenario();
    for (let offset = 1; offset < SCENARIO_LENGTH; offset++) {
      act(() => jest.advanceTimersByTime(1800));
      expect(screen.getByTestId('canvas-day').props.children).toMatch(
        new RegExp(`^${offset}:`),
      );
    }
    act(() => jest.advanceTimersByTime(1800 * 3));
    expect(screen.getByTestId('canvas-day').props.children).toBe('6:clear');
    expect(mockCanvas.mock.calls.at(-1)[0].day.soil).toEqual(
      expect.objectContaining({
        [mockCanvas.mock.calls.at(-1)[0].field.zones[0].id]: {
          moisture: 30,
          stress: 0.6,
        },
      }),
    );
  } finally {
    jest.useRealTimers();
  }
});

test('stops on the day the user picks', async () => {
  await renderScenario();
  jest.useFakeTimers();
  try {
    fireEvent.press(screen.getByTestId('twin-day-3'));
    expect(screen.getByTestId('canvas-day').props.children).toBe('3:rain');
    act(() => jest.advanceTimersByTime(1800 * 4));
    expect(screen.getByTestId('canvas-day').props.children).toBe('3:rain');

    const track = screen.getByTestId('twin-timeline');
    fireEvent(track, 'layout', { nativeEvent: { layout: { width: 700 } } });
    // 7 days on 700 px: each day takes 100 px.
    fireEvent(track, 'responderGrant', { nativeEvent: { locationX: 650 } });
    expect(screen.getByTestId('canvas-day').props.children).toBe('6:clear');
  } finally {
    jest.useRealTimers();
  }
});

test('keeps the forecast when the scenario has no days', async () => {
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast());
  render(
    <DigitalTwinCard fieldId={8} variant="forecast" scenarioDays={() => []} />,
  );
  await waitFor(() =>
    expect(screen.getByTestId('canvas-day').props.children).toBe('0:clear'),
  );
  expect(screen.getByText('twin.forecastSubtitle')).toBeTruthy();
  expect(screen.queryByTestId('twin-day-4')).toBeNull();
});

test('tells which scenario day is on the 3D', async () => {
  const onDayChange = jest.fn();
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast());
  render(
    <DigitalTwinCard
      fieldId={8}
      variant="forecast"
      scenarioDays={scenario}
      onDayChange={onDayChange}
    />,
  );
  await waitFor(() => expect(onDayChange).toHaveBeenCalledWith(0));

  fireEvent.press(screen.getByTestId('twin-day-4'));
  expect(onDayChange).toHaveBeenLastCalledWith(4);
});

test('says nothing about days without a scenario', async () => {
  const onDayChange = jest.fn();
  (loadTwinData as jest.Mock).mockResolvedValue(withForecast());
  render(
    <DigitalTwinCard
      fieldId={8}
      variant="forecast"
      onDayChange={onDayChange}
    />,
  );
  await waitFor(() =>
    expect(screen.getByTestId('canvas-day').props.children).toBe('0:clear'),
  );
  expect(onDayChange).not.toHaveBeenCalled();
});
