import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';

import TwinForecastScreen from '@/app/twin-forecast';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(() => true),
  },
  useLocalSearchParams: jest.fn(),
}));
jest.mock('@/digital-twin/DigitalTwinCard', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    DigitalTwinCard: ({
      fieldId,
      variant,
    }: {
      fieldId: number;
      variant: string;
    }) => <Text>{`twin:${variant}:${fieldId}`}</Text>,
  };
});

const params = useLocalSearchParams as jest.Mock;

describe('TwinForecastScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(router.canGoBack).mockReturnValue(true);
  });

  it('plays the forecast of the garden opened from the dashboard', () => {
    params.mockReturnValue({ fieldId: '8' });
    render(<TwinForecastScreen />);

    expect(screen.getByTestId('twin-forecast-screen')).toBeTruthy();
    expect(screen.getByText('twin:forecast:8')).toBeTruthy();
    fireEvent.press(screen.getByTestId('twin-forecast-back'));
    expect(router.back).toHaveBeenCalledTimes(1);
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('returns home when this screen has no history', () => {
    jest.mocked(router.canGoBack).mockReturnValue(false);
    params.mockReturnValue({ fieldId: '8' });
    render(<TwinForecastScreen />);

    fireEvent.press(screen.getByTestId('twin-forecast-back'));
    expect(router.back).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/app/home');
  });

  it('explains an invalid garden id', () => {
    params.mockReturnValue({ fieldId: '0' });
    render(<TwinForecastScreen />);

    expect(screen.getByText('settings.errors.invalidId')).toBeTruthy();
    expect(screen.queryByText(/twin:forecast/)).toBeNull();
  });
});
