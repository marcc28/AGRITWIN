import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';

import DeviceStatusDot from '@/components/DeviceStatusDot';
import { PROVIDER_MARKET_ROUTE } from '@/services/accountType';
import { clearAuth, getAuth } from '@/services/auth';

import { isAuthError, type Field } from '@/services/api';
import {
  DEVICE_HEALTH_LABEL,
  deviceHealthFromCounts,
} from '@/services/deviceHealth';
import {
  getCurrentField,
  peekCurrentField,
  setCurrentField,
  subscribeCurrentField,
} from '@/services/currentField';
import {
  getGardenPicker,
  loadGardenPickerFields,
  setGardenPicker,
  subscribeGardenPicker,
} from '@/services/gardenPicker';

type AppHeaderProps = Readonly<{
  showProfile?: boolean;
  /**
   * A provider has no gardens: the header does not load them and the logo
   * goes back to the market.
   */
  provider?: boolean;
}>;

export default function AppHeader({
  showProfile = false,
  provider = false,
}: AppHeaderProps) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  // Start from what is already in memory so the header does not flicker
  // empty every time a screen with it is opened.
  const [fields, setFields] = useState<Field[]>(() => getGardenPicker().fields);
  const [currentId, setCurrentId] = useState<number | null>(
    () => peekCurrentField()?.id ?? null,
  );
  const [gardenName, setGardenName] = useState(
    () => peekCurrentField()?.name ?? '',
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [username, setUsername] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function applyStoredField() {
      const stored = await getCurrentField();
      if (cancelled) {
        return;
      }
      setCurrentId(stored?.id ?? null);
      setGardenName(stored?.name ?? '');
    }

    async function loadHeader() {
      const auth = await getAuth();
      if (cancelled) {
        return;
      }

      setUsername(auth?.username ?? '');

      if (provider) {
        return;
      }

      if (!auth?.token) {
        setFields([]);
        setCurrentId(null);
        setGardenName('');
        setPickerOpen(false);
        setGardenPicker({ open: false, fields: [], currentId: null });
        return;
      }

      // Start loading the picker list as soon as authentication is known.
      const fieldsPromise = loadGardenPickerFields();
      await applyStoredField();

      try {
        const gardens = await fieldsPromise;
        if (cancelled) {
          return;
        }
        setFields(gardens);
        setGardenPicker({ fields: gardens });

        const stored = await getCurrentField();
        const storedStillMine = gardens.some(
          (field) => field.id === stored?.id,
        );
        let next = storedStillMine ? stored : null;
        if (!next && gardens[0]) {
          next = { id: gardens[0].id, name: gardens[0].name };
        }

        if (next) {
          setCurrentId(next.id);
          setGardenName(next.name);
          if (!storedStillMine) {
            await setCurrentField(next);
          }
        } else {
          setCurrentId(null);
          setGardenName('');
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (isAuthError(error)) {
          await clearAuth();
          router.replace('/auth/login');
        }
      }
    }

    if (provider) {
      void loadHeader();
      return () => {
        cancelled = true;
      };
    }

    const refreshTimer = setInterval(() => {
      void getAuth()
        .then((auth) => {
          if (cancelled || !auth?.token) {
            return;
          }
          return loadGardenPickerFields(true);
        })
        .catch((error) => {
          if (!cancelled && isAuthError(error)) {
            void clearAuth().then(() => router.replace('/auth/login'));
          }
        });
    }, 20000);

    const unsubscribeField = subscribeCurrentField(() => {
      void applyStoredField();
    });
    const unsubscribePicker = subscribeGardenPicker(() => {
      const next = getGardenPicker();
      setPickerOpen(next.open);
      setFields(next.fields);
    });
    void loadHeader();

    return () => {
      cancelled = true;
      clearInterval(refreshTimer);
      unsubscribeField();
      unsubscribePicker();
      setGardenPicker({ open: false });
    };
  }, [provider]);

  function handleTogglePicker() {
    if (!canOpen) {
      return;
    }

    if (pickerOpen) {
      setPickerOpen(false);
      setGardenPicker({ open: false });
      return;
    }

    const cached = getGardenPicker().fields;
    setPickerOpen(true);
    setGardenPicker({ open: true, fields: cached, currentId });

    // Render the cached list immediately; refresh it without blocking the menu.
    loadGardenPickerFields(true).catch((error) => {
      if (isAuthError(error)) {
        void clearAuth().then(() => router.replace('/auth/login'));
      }
    });
  }

  const canOpen = fields.length > 0;
  const currentField = fields.find((field) => field.id === currentId);
  const health =
    currentField?.devices_online == null
      ? null
      : deviceHealthFromCounts(
          currentField.device_count,
          currentField.devices_online,
        );

  return (
    <View
      style={{
        alignSelf: 'stretch',
        paddingTop: insets.top + 8,
        paddingBottom: 12,
        paddingHorizontal: 20,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        elevation: 2,
        shadowColor: colors.shadow,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      }}
    >
      <Pressable
        testID="header-logo"
        accessibilityRole="button"
        onPress={() =>
          router.push(provider ? PROVIDER_MARKET_ROUTE : '/field-selection')
        }
        style={{ flex: 1, minWidth: 0 }}
      >
        <Text
          numberOfLines={1}
          style={{
            fontSize: 20,
            fontWeight: '800',
            letterSpacing: 0.6,
            color: colors.primaryDark,
          }}
        >
          AGRITWIN
        </Text>
      </Pressable>

      {showProfile ? (
        <Pressable
          testID="header-profile"
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          accessibilityLabel={t('fieldSelection.profile')}
          hitSlop={8}
          style={({ pressed }) => ({
            marginLeft: 8,
            flexShrink: 1,
            minWidth: 0,
            maxWidth: '52%',
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 10,
            paddingVertical: 6,
            borderRadius: 16,
            backgroundColor: colors.surfaceSecondary,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Ionicons
            name="person-circle"
            size={16}
            color={colors.primaryDark}
            style={{ marginRight: 6 }}
          />
          <Text
            numberOfLines={1}
            style={{
              flexShrink: 1,
              fontSize: 12,
              fontWeight: '600',
              color: colors.text,
            }}
          >
            {username || t('settings.profile')}
          </Text>
        </Pressable>
      ) : gardenName && !provider ? (
        <View style={{ flexShrink: 1, minWidth: 0, maxWidth: '58%' }}>
          <Pressable
            onPress={() => void handleTogglePicker()}
            accessibilityRole="button"
            accessibilityLabel={gardenName}
            hitSlop={8}
            style={({ pressed }) => ({
              maxWidth: '100%',
              marginLeft: 8,
              flexDirection: 'row',
              alignItems: 'center',
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 16,
              backgroundColor: colors.surfaceSecondary,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            {health ? (
              <View
                accessible
                accessibilityLabel={t(DEVICE_HEALTH_LABEL[health])}
                style={{ marginRight: 6 }}
              >
                <DeviceStatusDot health={health} />
              </View>
            ) : null}
            <Text
              numberOfLines={1}
              style={{
                flexShrink: 1,
                fontSize: 12,
                fontWeight: '600',
                color: colors.text,
              }}
            >
              {gardenName}
            </Text>
            {canOpen ? (
              <Ionicons
                name={pickerOpen ? 'chevron-up' : 'chevron-down'}
                size={14}
                color={colors.text}
                style={{ marginLeft: 4 }}
              />
            ) : null}
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
