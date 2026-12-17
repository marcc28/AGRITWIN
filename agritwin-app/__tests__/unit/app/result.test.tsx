import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import PaymentResultScreen from '@/app/result';

let mockSessionId: string | undefined;
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ session_id: mockSessionId }),
  useRouter: () => ({ replace: mockReplace }),
}));

describe('PaymentResultScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockSessionId = 'cs_test_123';
  });

  it('shows the returned Stripe session status', async () => {
    const screen = render(<PaymentResultScreen />);

    await waitFor(() => {
      expect(
        screen.getByText('market.result.sessionOk'),
      ).toBeTruthy();
    });
    expect(screen.queryByText('market.result.checking')).toBeNull();
  });

  it('shows a warning when Stripe did not return a session id', async () => {
    mockSessionId = undefined;
    const screen = render(<PaymentResultScreen />);

    await waitFor(() => {
      expect(
        screen.getByText(
          'market.result.sessionMissing',
        ),
      ).toBeTruthy();
    });
  });

  it('returns to the home route', () => {
    const screen = render(<PaymentResultScreen />);

    fireEvent.press(screen.getByText('market.come_to_merkat'));
    expect(mockReplace).toHaveBeenCalledWith('/app/market');
  });
});
