import React from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import CropDetailScreen from '@/app/crop-detail';
import { useCachedQuery } from '@/hooks/use-cached-query';
import { router } from 'expo-router';
import { getAuth } from '@/services/auth';
import { deleteFieldZone } from '@/services/api_fieldCrops';
import { showAlert } from '@/utils/alert';

let mockParams: { id?: string | string[] } = { id: '7' };
let mockQueryResult: Record<string, unknown> = {};

jest.mock('@/hooks/use-cached-query', () => ({
  useCachedQuery: jest.fn(() => mockQueryResult),
}));

jest.mock('@/services/auth', () => ({ getAuth: jest.fn() }));
jest.mock('@/services/api_fieldCrops', () => ({
  deleteFieldZone: jest.fn(),
}));
jest.mock('@/utils/alert', () => ({ showAlert: jest.fn() }));

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/FieldCropsSection', () => ({
  FieldCropsSection: ({
    fieldId,
    onDeleteZone,
  }: {
    fieldId: number;
    onDeleteZone: (zone: { id: number; name: string }) => void;
  }) => {
    const React = jest.requireActual<typeof import('react')>('react');
    const { Pressable, Text } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return React.createElement(
      React.Fragment,
      null,
      React.createElement(Text, null, `field-crops-${fieldId}`),
      React.createElement(
        Pressable,
        {
          testID: 'delete-zone',
          onPress: () => onDeleteZone({ id: 3, name: 'North' }),
        },
        React.createElement(Text, null, 'Delete zone'),
      ),
    );
  },
}));

const mockedUseCachedQuery = useCachedQuery as jest.MockedFunction<
  typeof useCachedQuery
>;

describe('CropDetailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { id: '7' };
    mockQueryResult = {
      data: undefined,
      error: null,
      isError: false,
    };
    jest
      .mocked(getAuth)
      .mockResolvedValue({ token: 'token' } as Awaited<
        ReturnType<typeof getAuth>
      >);
    jest.mocked(deleteFieldZone).mockResolvedValue(undefined);
  });

  it('shows an invalid id and disables the field query', () => {
    mockParams = { id: 'bad-id' };

    render(<CropDetailScreen />);

    expect(screen.getByText('settings.errors.invalidId')).toBeTruthy();
    expect(mockedUseCachedQuery).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false }),
    );
  });

  it('shows loading while a valid field is being fetched', () => {
    render(<CropDetailScreen />);

    expect(screen.getByText('settings.loading')).toBeTruthy();
    expect(mockedUseCachedQuery).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true }),
    );
  });

  it('shows a field and its crops, then opens edit and back routes', () => {
    mockQueryResult = {
      data: { id: 7, name: 'Hort' },
      error: null,
      isError: false,
    };

    render(<CropDetailScreen />);

    expect(screen.getByText('Hort')).toBeTruthy();
    expect(screen.getByText('field-crops-7')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('settings.manageCrops.editCrops'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/editar_crops',
      params: { id: '7' },
    });

    fireEvent.press(screen.getByText('settings.manageCrops.back'));
    expect(router.replace).toHaveBeenCalledWith('/app/crops');
  });

  it('shows the original field loading error', () => {
    mockQueryResult = {
      data: undefined,
      error: new Error('Field unavailable'),
      isError: true,
    };

    render(<CropDetailScreen />);

    expect(screen.getByText('Field unavailable')).toBeTruthy();
    expect(screen.queryByText('settings.loading')).toBeNull();
  });

  it('uses a fallback when the field request fails without an Error', () => {
    mockQueryResult = {
      data: undefined,
      error: 'offline',
      isError: true,
    };

    render(<CropDetailScreen />);

    expect(screen.getByText('settings.errors.loadGarden')).toBeTruthy();
  });

  it('accepts array route params', () => {
    mockParams = { id: ['9', '10'] };
    mockQueryResult = {
      data: { id: 9, name: 'Camp nou' },
      error: null,
      isError: false,
    };

    render(<CropDetailScreen />);

    expect(screen.getByText('Camp nou')).toBeTruthy();
    expect(screen.getByText('field-crops-9')).toBeTruthy();
  });

  it('confirms and deletes a real zone', async () => {
    mockQueryResult = {
      data: { id: 7, name: 'Hort' },
      error: null,
      isError: false,
    };
    render(<CropDetailScreen />);

    fireEvent.press(screen.getByTestId('delete-zone'));
    expect(
      screen.getByText('settings.fieldExtras.deleteZoneConfirmTitle'),
    ).toBeTruthy();
    fireEvent.press(screen.getByText('settings.fieldExtras.confirmDeleteZone'));

    await waitFor(() =>
      expect(deleteFieldZone).toHaveBeenCalledWith(7, 3, 'token'),
    );
    expect(showAlert).not.toHaveBeenCalled();
  });

  it('shows an error when deleting a zone without an auth token', async () => {
    mockQueryResult = {
      data: { id: 7, name: 'Hort' },
      error: null,
      isError: false,
    };
    jest
      .mocked(getAuth)
      .mockResolvedValue(null as Awaited<ReturnType<typeof getAuth>>);
    render(<CropDetailScreen />);

    fireEvent.press(screen.getByTestId('delete-zone'));
    fireEvent.press(screen.getByText('settings.fieldExtras.confirmDeleteZone'));

    await waitFor(() => expect(showAlert).toHaveBeenCalled());
    expect(deleteFieldZone).not.toHaveBeenCalled();
  });
});
