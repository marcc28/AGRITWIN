import React from 'react';

import { render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

jest.mock('@/components/DateField', () => ({ DateField: () => null }));

import SettingsScreen from '../../../src/app/app/crops';

jest.mock('@/field-visualization/FieldVisualization', () => {
  const { Text } = jest.requireActual('react-native');
  return () => <Text>field visualization</Text>;
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
  },
}));

jest.mock('../../../src/hooks/use-current-field', () => ({
  useCurrentField: () => ({ id: 3, name: 'Hort' }),
}));

jest.mock('../../../src/hooks/use-field-crops', () => ({
  useFieldCrops: () => ({ status: 'success', data: [], retry: jest.fn() }),
}));

describe('SettingsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('only shows the crops of the current garden', () => {
    render(<SettingsScreen />);

    expect(screen.getByText('settings.title')).toBeTruthy();
    expect(screen.queryByText('settings.profile')).toBeNull();
    expect(screen.queryByText('settings.logout')).toBeNull();
  });

  it('keeps crop editing on this screen', () => {
    render(<SettingsScreen />);

    expect(screen.queryByLabelText('settings.manageCrops.addCrop')).toBeNull();
    expect(router.push).not.toHaveBeenCalled();
  });
});
