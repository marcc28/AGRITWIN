import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import {
  PlaceDeviceStep,
  tapToGround,
} from '@/components/device-setup/PlaceDeviceStep';
import { getField } from '@/services/api';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/services/api', () => ({ getField: jest.fn() }));

const mockedGetField = getField as jest.MockedFunction<typeof getField>;

const square = [
  { lat: 41, lon: 2 },
  { lat: 41, lon: 2.0002 },
  { lat: 41.0002, lon: 2.0002 },
  { lat: 41.0002, lon: 2 },
];

function fieldOf(
  values: { field_type?: string; boundary?: typeof square | null } = {},
) {
  return {
    field_type: 'open_field',
    boundary: square,
    excluded_zones: [],
    ...values,
  } as unknown as Awaited<ReturnType<typeof getField>>;
}

describe('PlaceDeviceStep', () => {
  beforeEach(() => {
    mockedGetField.mockReset();
  });

  it('maps a tap in the middle of the drawing to the middle of the field', () => {
    const ground = tapToGround(150, 130, 300, 260, {
      minX: 0,
      minZ: 0,
      width: 20,
      depth: 20,
    });
    expect(ground.x).toBeCloseTo(10, 5);
    expect(ground.z).toBeCloseTo(10, 5);
  });

  it('saves a home garden without an outline and without a position', async () => {
    mockedGetField.mockResolvedValue(
      fieldOf({ field_type: 'home_garden', boundary: null }),
    );
    const onConfirm = jest.fn();
    render(<PlaceDeviceStep fieldId={8} onConfirm={onConfirm} />);

    expect(await screen.findByText('addDevice.place.homeGarden')).toBeTruthy();
    fireEvent.press(screen.getByTestId('place-continue'));
    expect(onConfirm).toHaveBeenCalledWith(null);
  });

  it('says when another garden has no outline', async () => {
    mockedGetField.mockResolvedValue(fieldOf({ boundary: null }));
    render(<PlaceDeviceStep fieldId={8} onConfirm={jest.fn()} />);
    expect(await screen.findByText('addDevice.place.noOutline')).toBeTruthy();
  });

  it('lets the person retry when the garden cannot be loaded', async () => {
    mockedGetField.mockRejectedValueOnce(new Error('offline'));
    mockedGetField.mockResolvedValueOnce(
      fieldOf({ field_type: 'home_garden', boundary: null }),
    );
    render(<PlaceDeviceStep fieldId={8} onConfirm={jest.fn()} />);

    fireEvent.press(await screen.findByText('addDevice.place.retry'));
    expect(await screen.findByText('addDevice.place.homeGarden')).toBeTruthy();
    expect(mockedGetField).toHaveBeenCalledTimes(2);
  });

  it('accepts a tap inside the field and rejects one outside or in a hole', async () => {
    mockedGetField.mockResolvedValue(fieldOf());
    const onConfirm = jest.fn();
    render(<PlaceDeviceStep fieldId={8} onConfirm={onConfirm} />);
    const map = await screen.findByTestId('place-map');
    fireEvent(map, 'layout', {
      nativeEvent: { layout: { width: 300, height: 260 } },
    });

    fireEvent.press(map, { nativeEvent: { locationX: 2, locationY: 2 } });
    expect(screen.getByText('addDevice.place.outside')).toBeTruthy();
    expect(screen.getByTestId('place-confirm')).toBeDisabled();
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.press(map, { nativeEvent: { locationX: 150, locationY: 130 } });
    await waitFor(() =>
      expect(screen.queryByText('addDevice.place.outside')).toBeNull(),
    );
    fireEvent.press(screen.getByTestId('place-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    const point = onConfirm.mock.calls[0][0];
    expect(point.lat).toBeGreaterThan(41);
    expect(point.lat).toBeLessThan(41.0002);
    expect(point.lon).toBeGreaterThan(2);
    expect(point.lon).toBeLessThan(2.0002);
  });
});
