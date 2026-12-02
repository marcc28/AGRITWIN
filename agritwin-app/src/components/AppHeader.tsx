import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View, useColorScheme } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import {
  getBasketCount,
  getCachedBasketCount,
  subscribeBasketCount,
} from '@/services/api_basket';
import DeviceStatusDot from '@/components/DeviceStatusDot';
import { clearAuth, getAuth } from '@/services/auth';
import {
  getCachedProductManager,
  refreshProductManager,
} from '@/services/api_product_manager';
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
  showMarketBasket?: boolean;
}>;

export default function AppHeader({
  showProfile = false,
  showMarketBasket = false,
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
  const [basketCount, setBasketCount] = useState(getCachedBasketCount);
  const [productManager, setProductManager] = useState(false);
  const [productManagerUsername, setProductManagerUsername] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!showMarketBasket || !username) return;

    let active = true;
    const cachedPermission = getCachedProductManager(username);

    if (cachedPermission !== undefined) {
      setProductManagerUsername(username);
      setProductManager(cachedPermission);
    } else {
      setProductManagerUsername(null);
      setProductManager(false);
    }

    void refreshProductManager()
      .then((result) => {
        if (active && result.username === username) {
          setProductManagerUsername(username);
          setProductManager(result.isProductManager);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [showMarketBasket, username]);

  useEffect(() => {
    if (!showMarketBasket) return;

    let active = true;
    setBasketCount(getCachedBasketCount());
    const unsubscribe = subscribeBasketCount((count) => {
      if (active) setBasketCount(count);
    });
    const refreshBasketCount = async () => {
      try {
        await getBasketCount();
      } catch {
        // Keep the last known count if the server is temporarily unreachable.
      }
    };

    void refreshBasketCount();
    const interval = setInterval(() => void refreshBasketCount(), 15_000);

    return () => {
      active = false;
      clearInterval(interval);
      unsubscribe();
    };
  }, [showMarketBasket]);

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
  }, []);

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
        onPress={() => router.push('/field-selection')}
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
      {showMarketBasket &&
      productManagerUsername === username &&
      productManager ? (
        <Pressable
          testID="header-add-product"
          accessibilityRole="button"
          accessibilityLabel={t('market.addProduct')}
          onPress={() => router.push('/market/add-product')}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            marginLeft: 8,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 12,
            backgroundColor: colors.surfaceSecondary,
            opacity: pressed ? 0.6 : 1,
          })}
        >
          <Image
            source={require('@assets/images/package-plus.png')}
            style={{
              width: 28,
              height: 28,
              tintColor: colors.primaryDark,
            }}
            resizeMode="contain"
          />
        </Pressable>
      ) : null}

      {showMarketBasket ? (
        <Pressable
          testID="header-market-basket"
          accessibilityRole="button"
          accessibilityLabel={`${t('tabs.market')}: ${basketCount}`}
          onPress={() => router.push('/market/basket')}
          hitSlop={8}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            marginLeft: 8,
            marginRight: 4,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Image
            source={require('@assets/images/shopping.png')}
            style={{ width: 36, height: 36 }}
            resizeMode="contain"
          />
          <View
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              minWidth: 18,
              height: 18,
              paddingHorizontal: 4,
              borderRadius: 9,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.primaryDark,
              borderWidth: 1,
              borderColor: colors.surface,
            }}
          >
            <Text
              style={{
                color: colors.surface,
                fontSize: 10,
                fontWeight: '700',
              }}
            >
              {basketCount > 99 ? '99+' : basketCount}
            </Text>
          </View>
        </Pressable>
      ) : null}

      {showProfile ? (
        <Pressable
          testID="header-profile"
          onPress={() => router.push('/profile')}
          accessibilityRole="button"
          accessibilityLabel={t('fieldSelection.profile')}
          hitSlop={8}
          style={({ pressed }) => ({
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
          <Ionicons
            name="person-circle"
            size={16}
            color={colors.primaryDark}
            style={{ marginRight: 6 }}
          />
          <Text
            numberOfLines={1}
            style={{
              maxWidth: 160,
              fontSize: 12,
              fontWeight: '600',
              color: colors.text,
            }}
          >
            {username || t('settings.profile')}
          </Text>
        </Pressable>
      ) : gardenName ? (
        <View>
          <Pressable
            onPress={() => void handleTogglePicker()}
            accessibilityRole="button"
            accessibilityLabel={gardenName}
            hitSlop={8}
            style={({ pressed }) => ({
              maxWidth: 220,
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
