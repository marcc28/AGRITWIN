// Phone notifications, only on Android: the permission is asked once, the
// push token is sent to the backend and the notifications it sends are shown,
// also while the app is open.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import i18next from 'i18next';
import { Platform } from 'react-native';

import { savePushToken } from './api';

const ASKED_KEY = 'agritwin_notifications_asked';
// The backend sends to the default channel.
const CHANNEL_ID = 'default';

let registeredUser: string | null = null;

/** Shows the notifications that arrive while the app is open. */
export function setupNotifications() {
  if (Platform.OS !== 'android') return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Asks only once: if the user refuses, the app does not ask again. */
async function hasPermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain || (await SecureStore.getItemAsync(ASKED_KEY))) {
    return false;
  }
  await SecureStore.setItemAsync(ASKED_KEY, 'true');
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** Sends the push token of the phone to the backend, once per user. */
export async function registerPushToken(username: string): Promise<void> {
  if (Platform.OS !== 'android' || !Device.isDevice) return;
  if (registeredUser === username) return;
  registeredUser = username;
  try {
    // Android needs the channel before asking the permission.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: i18next.t('notifications.channel'),
      importance: Notifications.AndroidImportance.HIGH,
    });
    if (!(await hasPermission())) return;
    const { data } = await Notifications.getExpoPushTokenAsync({
      projectId: Constants.expoConfig?.extra?.eas?.projectId,
    });
    await savePushToken(data);
  } catch {
    // Without notifications the app keeps working.
    registeredUser = null;
  }
}
