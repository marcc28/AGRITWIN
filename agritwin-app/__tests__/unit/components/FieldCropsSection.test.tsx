import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { FieldCropsSection } from '@/components/FieldCropsSection';
import { useCachedQuery } from '@/hooks/use-cached-query';

let mockQueryResults: Array<Record<string, any>> = [];

jest.mock('@/hooks/use-cached-query', () => ({
  useCachedQuery: jest.fn(() => mockQueryResults.shift()),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('@/components/FieldCropsCard', () => ({
  FieldCropsCard: ({ state, zonesState, onRetry }: any) => {
    const React = jest.requireActual<typeof import('react')>('react');
    const { Pressable, Text, View } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return React.createElement(
      View,
      null,
      React.createElement(
        Text,
        null,
        `crops:${state.status}:${state.error ?? ''}`,
      ),
      React.createElement(
        Text,
        null,
        `zones:${zonesState.status}:${zonesState.data.map((zone: any) => zone.name).join(',')}:${zonesState.error ?? ''}`,
      ),
      React.createElement(
        Pressable,
        { testID: 'retry-zones', onPress: onRetry },
        React.createElement(Text, null, 'Retry'),
      ),
    );
  },
}));

const mockedUseCachedQuery = useCachedQuery as jest.MockedFunction<
  typeof useCachedQuery
>;

describe('FieldCropsSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('passes crop data and only real zones to the card', () => {
    const retryCrops = jest.fn();
    const retryZones = jest.fn();
    mockQueryResults = [
      { data: [{ id: 1 }], error: null, isError: false, refetch: retryCrops },
      {
        data: [
          { id: 1, name: 'Whole field', is_virtual: true },
          { id: 2, name: 'North', is_virtual: false },
        ],
        error: null,
        isError: false,
        refetch: retryZones,
      },
    ];

    render(<FieldCropsSection fieldId={7} fieldName="Hort" />);

    expect(screen.getByText('crops:success:')).toBeTruthy();
    expect(screen.getByText('zones:success:North:')).toBeTruthy();
    expect(mockedUseCachedQuery).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ enabled: true }),
    );
    fireEvent.press(screen.getByTestId('retry-zones'));
    expect(retryCrops).toHaveBeenCalledTimes(1);
    expect(retryZones).toHaveBeenCalledTimes(1);
  });

  it('uses the supplied fallback for non-Error crop and zone failures', () => {
    mockQueryResults = [
      { data: undefined, error: 'offline', isError: true, refetch: jest.fn() },
      { data: undefined, error: 'offline', isError: true, refetch: jest.fn() },
    ];

    render(
      <FieldCropsSection fieldId={7} errorFallback="Could not load crops" />,
    );

    expect(screen.getByText('crops:error:Could not load crops')).toBeTruthy();
    expect(screen.getByText('zones:error::Could not load crops')).toBeTruthy();
  });

  it('uses the generic translated error when no fallback is supplied', () => {
    mockQueryResults = [
      { data: undefined, error: 'offline', isError: true, refetch: jest.fn() },
      { data: undefined, error: null, isError: false, refetch: jest.fn() },
    ];

    render(<FieldCropsSection fieldId={7} />);

    expect(screen.getByText('crops:error:fieldCrops.loadError')).toBeTruthy();
    expect(screen.getByText('zones:loading::')).toBeTruthy();
  });
});
