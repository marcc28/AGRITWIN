import { Platform, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccountType } from '@/hooks/use-account-type';
import { useCurrentField } from '@/hooks/use-current-field';
import { isProviderAccount } from '@/services/accountType';
import { styles } from '@/styles/garden-chat.styles';

/** Screens without the chat button: before a garden is chosen, and the chat itself. */
const HIDDEN_ON = new Set([
  '',
  'index',
  'auth',
  'provider',
  'create-field',
  'field-selection',
  'garden-chat',
]);

/** Space kept free under the button for the tab bar of the main screens. */
const TAB_BAR_HEIGHT = Platform.OS === 'web' ? 70 : 64;
const GAP = 14;

/**
 * Whether the chat button is shown on this screen. It is for client
 * accounts only: a provider has no garden.
 */
export function showsGardenChatButton(
  segments: readonly string[],
  accountType: string | null | undefined,
  hasGarden: boolean,
): boolean {
  if (!hasGarden || accountType === undefined) return false;
  if (isProviderAccount(accountType)) return false;
  return !HIDDEN_ON.has(segments[0] ?? '');
}

/**
 * Round chat button, like the one of a messaging app, that stays at the
 * bottom of every screen of the app. It opens the garden chat, where the
 * answer is played on the 3D twin.
 */
export default function GardenChatButton({
  segments,
}: {
  segments: readonly string[];
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const accountType = useAccountType();
  const field = useCurrentField();

  if (!showsGardenChatButton(segments, accountType, !!field)) return null;

  // On the main screens the tab bar is at the bottom; elsewhere only the
  // safe area of the phone.
  const onTabs = segments[0] === 'app';
  const bottom = insets.bottom + GAP + (onTabs ? TAB_BAR_HEIGHT : 0);

  return (
    <Pressable
      testID="garden-chat-button"
      accessibilityRole="button"
      accessibilityLabel={t('gardenChat.open')}
      onPress={() => router.push('/garden-chat')}
      style={({ pressed }) => [
        styles.floatingButton,
        { bottom },
        pressed && styles.floatingButtonPressed,
      ]}
    >
      <Ionicons name="chatbubble-ellipses" size={28} color="#FFFFFF" />
    </Pressable>
  );
}
