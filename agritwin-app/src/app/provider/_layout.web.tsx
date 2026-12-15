import {
  View,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Tabs, TabList, TabTrigger, TabSlot } from 'expo-router/ui';

import AppHeader from '@/components/AppHeader';
import WebTabButton from '@/components/WebTabButton';
import { Colors } from '@/constants/theme';

/**
 * The provider area on the web: the market and the provider's own products.
 * A provider has no garden, calendar, diagnosis or devices tabs.
 */
export default function ProviderWebLayout() {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  const compactLandscape = width > height && height < 600;
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader provider showProfile />

      <View style={styles.body}>
        <Tabs style={styles.tabs}>
          <TabSlot style={styles.slot} />
          <TabList
            style={[
              styles.tabList,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
              },
              compactLandscape ? styles.tabListCompact : null,
            ]}
          >
            <TabTrigger name="market" href="/provider/market" asChild>
              <WebTabButton
                name="market"
                basePath="/provider"
                label={t('tabs.market')}
                icon={require('@assets/images/tabIcons/market.png')}
              />
            </TabTrigger>
            <TabTrigger name="products" href="/provider/products" asChild>
              <WebTabButton
                name="products"
                basePath="/provider"
                label={t('tabs.myProducts')}
                icon={require('@assets/images/package-plus.png')}
              />
            </TabTrigger>
          </TabList>
        </Tabs>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  body: {
    flex: 1,
  },
  tabs: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  tabList: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 10,
    paddingHorizontal: 10,
  },
  tabListCompact: {
    paddingTop: 3,
    paddingBottom: 4,
  },
});
