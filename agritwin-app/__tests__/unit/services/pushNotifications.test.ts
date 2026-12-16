import { Platform } from 'react-native';

// The same mock objects are used by every fresh copy of the module.
const mockNotifications = {
  AndroidImportance: { HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
};
const mockSecureStore = { getItemAsync: jest.fn(), setItemAsync: jest.fn() };
const mockSavePushToken = jest.fn();

jest.mock('expo-notifications', () => mockNotifications);
jest.mock('expo-device', () => ({ isDevice: true }));
jest.mock('expo-constants', () => ({
  expoConfig: { extra: { eas: { projectId: 'project-1' } } },
}));
jest.mock('expo-secure-store', () => mockSecureStore);
jest.mock('i18next', () => ({ t: (key: string) => key }));
jest.mock('../../../src/services/api', () => ({
  savePushToken: (token: string) => mockSavePushToken(token),
}));

const notifications = mockNotifications;
const secureStore = mockSecureStore;
const mockedSave = mockSavePushToken;
const TOKEN = 'ExponentPushToken[abc]';

type PushModule = typeof import('../../../src/services/pushNotifications');

/** A fresh copy of the module, so every test starts without a registered user. */
function load(): PushModule {
  let loaded: PushModule | undefined;
  jest.isolateModules(() => {
    loaded = jest.requireActual<PushModule>(
      '../../../src/services/pushNotifications',
    );
  });
  return loaded as PushModule;
}

function setPlatform(os: string) {
  Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
}

function permission(granted: boolean, canAskAgain = true) {
  return { granted, canAskAgain } as never;
}

describe('push notifications', () => {
  const originalOs = Platform.OS;

  beforeEach(() => {
    jest.clearAllMocks();
    setPlatform('android');
    secureStore.getItemAsync.mockResolvedValue(null);
    notifications.getPermissionsAsync.mockResolvedValue(permission(false));
    notifications.requestPermissionsAsync.mockResolvedValue(permission(true));
    notifications.getExpoPushTokenAsync.mockResolvedValue({
      data: TOKEN,
      type: 'expo',
    });
    mockedSave.mockResolvedValue(undefined);
  });

  afterAll(() => setPlatform(originalOs));

  it('asks once, creates the channel and sends the token of the phone', async () => {
    await load().registerPushToken('cinta');

    expect(notifications.setNotificationChannelAsync).toHaveBeenCalledWith(
      'default',
      { name: 'notifications.channel', importance: 4 },
    );
    expect(secureStore.setItemAsync).toHaveBeenCalledWith(
      'agritwin_notifications_asked',
      'true',
    );
    expect(notifications.getExpoPushTokenAsync).toHaveBeenCalledWith({
      projectId: 'project-1',
    });
    expect(mockedSave).toHaveBeenCalledWith(TOKEN);
  });

  it('does not ask again when the permission is already given', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(permission(true));

    await load().registerPushToken('cinta');

    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedSave).toHaveBeenCalledWith(TOKEN);
  });

  it('does not ask on every start after the user said no', async () => {
    secureStore.getItemAsync.mockResolvedValue('true');

    await load().registerPushToken('cinta');

    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(mockedSave).not.toHaveBeenCalled();
  });

  it('keeps working when the user refuses the permission', async () => {
    notifications.requestPermissionsAsync.mockResolvedValue(permission(false));

    await expect(load().registerPushToken('cinta')).resolves.toBeUndefined();

    expect(notifications.getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(mockedSave).not.toHaveBeenCalled();
  });

  it('does not ask when Android will not show the question again', async () => {
    notifications.getPermissionsAsync.mockResolvedValue(
      permission(false, false),
    );

    await load().registerPushToken('cinta');

    expect(notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('sends the token once per user and again for a new user', async () => {
    const push = load();

    await push.registerPushToken('cinta');
    await push.registerPushToken('cinta');
    await push.registerPushToken('marc');

    expect(mockedSave).toHaveBeenCalledTimes(2);
  });

  it('tries again later when sending the token fails', async () => {
    const push = load();
    mockedSave.mockRejectedValueOnce(new Error('offline'));

    await expect(push.registerPushToken('cinta')).resolves.toBeUndefined();
    await push.registerPushToken('cinta');

    expect(mockedSave).toHaveBeenCalledTimes(2);
  });

  it('does nothing on iOS and on the web', async () => {
    for (const os of ['ios', 'web']) {
      setPlatform(os);
      const push = load();

      push.setupNotifications();
      await push.registerPushToken('cinta');
    }

    expect(notifications.setNotificationHandler).not.toHaveBeenCalled();
    expect(notifications.getPermissionsAsync).not.toHaveBeenCalled();
  });

  it('shows the notifications that arrive with the app open', async () => {
    load().setupNotifications();

    const handler = notifications.setNotificationHandler.mock.calls[0][0];
    await expect(handler?.handleNotification({} as never)).resolves.toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    });
  });
});
