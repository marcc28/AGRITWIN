import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import GardenChatButton, {
  showsGardenChatButton,
} from '@/components/garden-chat/GardenChatButton';
import { useAccountType } from '@/hooks/use-account-type';
import { useCurrentField } from '@/hooks/use-current-field';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 20, left: 0 }),
}));
jest.mock('@/hooks/use-account-type', () => ({ useAccountType: jest.fn() }));
jest.mock('@/hooks/use-current-field', () => ({ useCurrentField: jest.fn() }));

const accountType = useAccountType as jest.Mock;
const currentField = useCurrentField as jest.Mock;

describe('showsGardenChatButton', () => {
  it('is on every screen of a client with a garden', () => {
    for (const segments of [
      ['app', 'home'],
      ['app', 'market'],
      ['field-detail'],
      ['twin-forecast'],
      ['weather'],
      ['profile'],
    ]) {
      expect(showsGardenChatButton(segments, 'client', true)).toBe(true);
    }
    expect(
      showsGardenChatButton(['app', 'home'], 'client_provider', true),
    ).toBe(true);
  });

  it('is not before a garden is chosen nor on the chat itself', () => {
    for (const segments of [
      [],
      ['auth', 'login'],
      ['create-field'],
      ['field-selection'],
      ['garden-chat'],
      ['provider', 'market'],
    ]) {
      expect(showsGardenChatButton(segments, 'client', true)).toBe(false);
    }
  });

  it('is not for a provider, without a garden or before the account is read', () => {
    expect(showsGardenChatButton(['app', 'home'], 'provider', true)).toBe(
      false,
    );
    expect(showsGardenChatButton(['app', 'home'], 'client', false)).toBe(false);
    expect(showsGardenChatButton(['app', 'home'], undefined, true)).toBe(false);
  });
});

describe('GardenChatButton', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    accountType.mockReturnValue('client');
    currentField.mockReturnValue({ id: 8, name: 'Hort' });
  });

  it('opens the garden chat', () => {
    render(<GardenChatButton segments={['app', 'home']} />);

    const button = screen.getByTestId('garden-chat-button');
    expect(button.props.accessibilityLabel).toBe('gardenChat.open');
    fireEvent.press(button);
    expect(router.push).toHaveBeenCalledWith('/garden-chat');
  });

  it('stays above the tab bar on the main screens', () => {
    const bottomOf = (segments: string[]) => {
      const { unmount } = render(<GardenChatButton segments={segments} />);
      const style = [screen.getByTestId('garden-chat-button').props.style]
        .flat(Infinity)
        .reduce((all, part) => ({ ...all, ...part }), {});
      unmount();
      return style.bottom as number;
    };

    expect(bottomOf(['app', 'home'])).toBeGreaterThan(bottomOf(['weather']));
    expect(bottomOf(['weather'])).toBe(20 + 14);
  });

  it('is not drawn where it is hidden', () => {
    currentField.mockReturnValue(null);
    render(<GardenChatButton segments={['app', 'home']} />);

    expect(screen.queryByTestId('garden-chat-button')).toBeNull();
  });
});
