import {
  View,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { Tabs, TabList, TabTrigger, TabSlot } from 'expo-router/ui';

import { Colors } from '@/constants/theme';
import AppHeader from '@/components/AppHeader';
import GardenPickerOverlay from '@/components/GardenPickerOverlay';
import WebTabButton from '@/components/WebTabButton';

export default function WebLayout() {
  const { t } = useTranslation();
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  const compactLandscape = width > height && height < 600;
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader />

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
            <TabTrigger name="home" href="/app/home" asChild>
              <WebTabButton
                name="home"
                label={t('tabs.home')}
                icon={require('@assets/images/tabIcons/home.png')}
              />
            </TabTrigger>
            <TabTrigger name="calendar" href="/app/calendar" asChild>
              <WebTabButton
                name="calendar"
                label={t('tabs.calendar')}
                icon={require('@assets/images/tabIcons/edit_calendar.png')}
              />
            </TabTrigger>
            <TabTrigger name="diagnosis" href="/app/diagnosis" asChild>
              <WebTabButton
                name="diagnosis"
                label={t('tabs.diagnosis')}
                icon={require('@assets/images/tabIcons/diagnosis.png')}
              />
            </TabTrigger>
            <TabTrigger name="market" href="/app/market" asChild>
              <WebTabButton
                name="market"
                label={t('tabs.market')}
                icon={require('@assets/images/tabIcons/market.png')}
              />
            </TabTrigger>
            <TabTrigger name="crops" href="/app/crops" asChild>
              <WebTabButton
                name="Crops"
                label={t('tabs.Crops')}
                icon={require('@assets/images/brote.png')}
              />
            </TabTrigger>
          </TabList>
        </Tabs>
      </View>

      <GardenPickerOverlay />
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
    justifyContent: 'space-between',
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
