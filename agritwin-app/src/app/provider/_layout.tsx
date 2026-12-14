import { View, useColorScheme } from 'react-native';
import { NativeTabs } from 'expo-router/unstable-native-tabs';
import { useTranslation } from 'react-i18next';

import AppHeader from '@/components/AppHeader';
import { Colors } from '@/constants/theme';

/**
 * The provider area: the market and the provider's own products. A provider
 * has no garden, calendar, diagnosis or devices tabs. The profile (with log
 * out) opens from the header, as for the other accounts.
 */
export default function ProviderLayout() {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <AppHeader provider showProfile />

      <View style={{ flex: 1 }}>
        <NativeTabs
          backgroundColor={colors.surface}
          indicatorColor={colors.primary}
          labelStyle={{
            selected: { color: colors.primary },
          }}
        >
          <NativeTabs.Trigger name="market">
            <NativeTabs.Trigger.Label>
              {t('tabs.market')}
            </NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              src={require('@assets/images/tabIcons/market.png')}
              renderingMode="template"
            />
          </NativeTabs.Trigger>

          <NativeTabs.Trigger name="products">
            <NativeTabs.Trigger.Label>
              {t('tabs.myProducts')}
            </NativeTabs.Trigger.Label>
            <NativeTabs.Trigger.Icon
              src={require('@assets/images/package-plus.png')}
              renderingMode="template"
            />
          </NativeTabs.Trigger>
        </NativeTabs>
      </View>
    </View>
  );
}
