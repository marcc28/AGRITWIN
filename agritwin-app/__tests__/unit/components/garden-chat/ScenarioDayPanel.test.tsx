import React from 'react';
import { render, screen } from '@testing-library/react-native';

import ScenarioDayPanel from '@/components/garden-chat/ScenarioDayPanel';
import type { WaterSimulation } from '@/services/api_waterQuestion';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
    i18n: { resolvedLanguage: 'en', language: 'en' },
  }),
}));

function day(moisture: number, ks: number, extra = {}) {
  return {
    date: '',
    soil_moisture_percent: moisture,
    ks,
    rain_mm: 0,
    irrigation_mm: 0,
    ...extra,
  };
}

const simulation = {
  status: 'ok',
  zones: [
    {
      zone_id: 7,
      zone_name: 'Zona 1',
      crop_name: 'Fragola',
      days: [
        { ...day(48, 1), date: '2026-12-16' },
        { ...day(31, 0.8), date: '2026-12-17' },
        { ...day(22.5, 0.4, { rain_mm: 2.5 }), date: '2026-12-18' },
      ],
    },
    {
      zone_id: 8,
      zone_name: 'Zona 2',
      crop_name: 'Lattuga',
      days: [
        { ...day(60, 1), date: '2026-12-16' },
        { ...day(57, 1, { irrigation_mm: 4 }), date: '2026-12-17' },
        { ...day(55, 1), date: '2026-12-18' },
      ],
    },
  ],
} as unknown as WaterSimulation;

describe('ScenarioDayPanel', () => {
  it('shows every zone on the day of the 3D', () => {
    render(<ScenarioDayPanel simulation={simulation} offset={2} />);

    expect(screen.getByText(/^gardenChat\.day\.title:\{"day":3,/)).toBeTruthy();
    expect(screen.getByText('Zona 1 · Fragola')).toBeTruthy();
    expect(screen.getByText('gardenChat.day.thirst.veryThirsty')).toBeTruthy();
    expect(screen.getByText('22.5%')).toBeTruthy();
    expect(
      screen.getByText(
        'gardenChat.day.thirstyDays:{"days":2} · gardenChat.day.rain:{"mm":"2.5"}',
      ),
    ).toBeTruthy();
    expect(screen.getByText('gardenChat.day.thirst.fine')).toBeTruthy();
    expect(screen.getByTestId('scenario-zone-7-bar').props.style).toEqual(
      expect.arrayContaining([expect.objectContaining({ width: '22.5%' })]),
    );
  });

  it('shows a thirst that begins and the water given', () => {
    render(<ScenarioDayPanel simulation={simulation} offset={1} />);

    expect(screen.getByText('gardenChat.day.thirst.thirsty')).toBeTruthy();
    expect(
      screen.getByText('gardenChat.day.irrigation:{"mm":"4"}'),
    ).toBeTruthy();
    // One thirsty day is said by the badge, not repeated below.
    expect(screen.queryByText(/thirstyDays/)).toBeNull();
  });

  it('shows nothing without simulated days', () => {
    render(<ScenarioDayPanel simulation={null} offset={0} />);

    expect(screen.queryByTestId('scenario-day-panel')).toBeNull();
  });
});
