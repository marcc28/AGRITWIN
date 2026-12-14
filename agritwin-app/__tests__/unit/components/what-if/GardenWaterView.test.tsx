import React from 'react';

import { fireEvent, render, screen } from '@testing-library/react-native';

import { GardenWaterView } from '../../../../src/components/what-if/GardenWaterView';
import type { ZoneStates } from '../../../../src/utils/waterSimulation';
import {
  moistureColor,
  STRESS_COLOR,
} from '../../../../src/utils/waterSimulation';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) =>
      options ? `${key} ${JSON.stringify(options)}` : key,
  }),
}));

jest.mock('react-native-svg', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { Pressable, Text, View } =
    jest.requireActual<typeof import('react-native')>('react-native');
  const Mock = ({ children, ...props }: Record<string, unknown>) => (
    <View {...props}>{children as React.ReactNode}</View>
  );
  const Polygon = ({ onPress, ...props }: Record<string, unknown>) => (
    <Pressable onPress={onPress as () => void} {...props} />
  );
  const SvgText = ({ children }: { children?: React.ReactNode }) => (
    <Text>{children}</Text>
  );
  return {
    __esModule: true,
    default: Mock,
    Circle: Mock,
    Ellipse: Mock,
    G: Mock,
    Line: Mock,
    Polygon,
    Rect: Mock,
    Text: SvgText,
  };
});

const BORDER = [
  { lat: 41.6176, lon: 0.62 },
  { lat: 41.6176, lon: 0.6204 },
  { lat: 41.6178, lon: 0.6204 },
  { lat: 41.6178, lon: 0.62 },
];
const WEST = [
  { lat: 41.6176, lon: 0.62 },
  { lat: 41.6176, lon: 0.6202 },
  { lat: 41.6178, lon: 0.6202 },
  { lat: 41.6178, lon: 0.62 },
];
const ZONES = [
  { id: 1, name: 'Tomatoes', points: WEST, is_virtual: false },
  { id: 2, name: 'Lettuce', points: [], is_virtual: false },
];

function state(zoneId: number, moisture: number, stress: boolean) {
  return {
    zoneId,
    zoneName: zoneId === 1 ? 'Tomatoes' : 'Lettuce',
    cropName: 'Tomate',
    isWholeField: false,
    date: '2026-06-03',
    soilMoisturePercent: moisture,
    waterStress: stress,
    irrigationMm: 0,
    rainMm: 0,
  };
}

describe('GardenWaterView', () => {
  it('colours each bed by its moisture and marks a bed short of water', () => {
    const states: ZoneStates = { 1: state(1, 28.4, true) };
    render(<GardenWaterView border={BORDER} zones={ZONES} states={states} />);

    const bed = screen.getByTestId('zone-1-top');
    expect(bed.props.fill).toBe(moistureColor(28.4));
    expect(bed.props.stroke).toBe(STRESS_COLOR);
    expect(screen.getByText('28.4%')).toBeTruthy();
    expect(screen.getByTestId('plant-1-0')).toBeTruthy();
    expect(
      screen.getByTestId('garden-water-view').props.accessibilityLabel,
    ).toBe('whatIf.view.label {"zones":1,"stressed":1}');
  });

  it('draws healthy plants on a wet bed', () => {
    render(
      <GardenWaterView
        border={BORDER}
        zones={ZONES}
        states={{ 1: state(1, 55, false) }}
      />,
    );
    expect(screen.getByTestId('label-1')).toBeTruthy();
    expect(screen.getByText('55%')).toBeTruthy();
  });

  it('draws a zone without a state as an empty bed without plants', () => {
    render(<GardenWaterView border={BORDER} zones={ZONES} states={{}} />);
    expect(screen.getByTestId('zone-1-top')).toBeTruthy();
    expect(screen.queryByTestId('plant-1-0')).toBeNull();
    expect(screen.queryByTestId('garden-water-view-unplaced')).toBeNull();
  });

  it('selects a bed or a zone listed beside the drawing', () => {
    const onZonePress = jest.fn();
    render(
      <GardenWaterView
        border={BORDER}
        zones={ZONES}
        states={{ 1: state(1, 50, false), 2: state(2, 41, false) }}
        onZonePress={onZonePress}
      />,
    );

    expect(screen.getByTestId('garden-water-view-unplaced')).toBeTruthy();
    fireEvent.press(screen.getByText('Lettuce: 41%'));
    expect(onZonePress).toHaveBeenCalledWith(2);
    fireEvent.press(screen.getByTestId('zone-1-top'));
    expect(onZonePress).toHaveBeenCalledWith(1);
  });

  it('outlines the selected bed and lists a stressed zone without a handler', () => {
    render(
      <GardenWaterView
        border={BORDER}
        zones={ZONES}
        states={{ 1: state(1, 50, false), 2: state(2, 22, true) }}
        selectedZoneId={1}
      />,
    );
    expect(screen.getByTestId('zone-1-top').props.strokeWidth).toBe(6);
    expect(screen.getByText('Lettuce: 22%')).toBeTruthy();
  });

  it('says so when the garden has nothing to draw', () => {
    render(<GardenWaterView border={null} zones={[ZONES[1]]} states={{}} />);
    expect(screen.getByTestId('garden-water-view-empty')).toBeTruthy();
    expect(screen.getByText('whatIf.view.noOutline')).toBeTruthy();
  });
});
