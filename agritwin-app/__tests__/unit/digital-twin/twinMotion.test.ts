import {
  sceneMoves,
  twinFrameloop,
  twinPictureKey,
} from '@/digital-twin/twinMotion';
import type { SceneWeather, TwinDayView } from '@/digital-twin/twinForecast';

function weather(patch: Partial<SceneWeather> = {}): SceneWeather {
  return {
    sky: 'clear',
    night: false,
    precipitationMm: 0,
    windSpeed: 2,
    snowCover: 0,
    ...patch,
  };
}

function picture(scene: SceneWeather | null, moisture = 40) {
  const day: TwinDayView | null = scene
    ? {
        offset: 0,
        date: '2026-06-01',
        weather: null,
        live: null,
        scene,
        soil: { a: { moisture, stress: 0.2 } },
      }
    : null;
  return twinPictureKey({
    field: { id: 8, width: 20, depth: 12, zones: [{}] },
    day,
    growth: { a: { kind: 'noDate' } },
    selectedZoneId: null,
  });
}

test('a calm garden is one frame, even when animation is allowed', () => {
  expect(sceneMoves(weather())).toBe(false);
  expect(twinFrameloop(true, weather())).toBe('demand');
  expect(twinFrameloop(true, null)).toBe('demand');
});

test('rain, snow, storms and strong wind keep drawing while they are on screen', () => {
  expect(twinFrameloop(true, weather({ sky: 'rain' }))).toBe('always');
  expect(twinFrameloop(true, weather({ sky: 'snow' }))).toBe('always');
  expect(twinFrameloop(true, weather({ sky: 'storm' }))).toBe('always');
  expect(twinFrameloop(true, weather({ precipitationMm: 8 }))).toBe('always');
  expect(twinFrameloop(true, weather({ windSpeed: 6 }))).toBe('always');
  expect(twinFrameloop(true, weather({ windSpeed: 5.9 }))).toBe('demand');
  expect(twinFrameloop(false, weather({ sky: 'storm' }))).toBe('demand');
});

test('a small humidity change does not ask for a new frame', () => {
  const calm = weather();
  expect(picture(calm, 40)).toBe(picture(calm, 40.8));
  expect(picture(calm, 40)).not.toBe(picture(calm, 44));
});

test('a new forecast or an alert changes the picture', () => {
  expect(picture(weather())).not.toBe(
    picture(weather({ sky: 'storm', precipitationMm: 12 })),
  );
  expect(picture(weather())).not.toBe(picture(weather({ night: true })));
});
