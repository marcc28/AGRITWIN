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

  it('says that the moisture is the one expected at the end of the day', () => {
    render(<ScenarioDayPanel simulation={simulation} offset={2} />);

    expect(screen.getByText('gardenChat.day.endOfDay')).toBeTruthy();
    // After the first day there is no measured starting point.
    expect(screen.queryByTestId('scenario-zone-7-now')).toBeNull();
  });

  it('shows the sensor reading and the evening moisture on the first day', () => {
    const first = {
      ...simulation,
      simulated_data: false,
      zones: simulation.zones.map((item) => ({
        ...item,
        initial_soil_moisture_percent: 0,
      })),
    } as unknown as WaterSimulation;

    render(<ScenarioDayPanel simulation={first} offset={0} />);

    expect(screen.getByTestId('scenario-zone-7-now').props.children).toBe(
      'gardenChat.day.now:{"now":"0","end":"48"}',
    );
  });

  it('says when the starting moisture is estimated', () => {
    const estimated = {
      ...simulation,
      simulated_data: true,
      zones: simulation.zones.map((item) => ({
        ...item,
        initial_soil_moisture_percent: 40,
      })),
    } as unknown as WaterSimulation;

    render(<ScenarioDayPanel simulation={estimated} offset={0} />);

    expect(screen.getByTestId('scenario-zone-8-now').props.children).toBe(
      'gardenChat.day.nowEstimated:{"now":"40","end":"60"}',
    );
  });

  it('shows nothing without simulated days', () => {
    render(<ScenarioDayPanel simulation={null} offset={0} />);

    expect(screen.queryByTestId('scenario-day-panel')).toBeNull();
  });
});
