import { Pressable, ScrollView, Text, useColorScheme } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';

/** Shown when Stripe has accepted the payment and returned to the app. */
export default function PaymentCompleteScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <Text
        style={{
          fontSize: 28,
          fontWeight: '700',
          color: colors.text,
          textAlign: 'center',
        }}
      >
        {t('market.checkout.completedTitle')}
      </Text>
      <Text
        style={{
          marginTop: 12,
          fontSize: 16,
          lineHeight: 22,
          color: colors.text,
          textAlign: 'center',
        }}
      >
        {t('market.checkout.completedBody')}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.replace('/app/market')}
        style={{
          marginTop: 28,
          minHeight: 48,
          maxWidth: '100%',
          paddingHorizontal: 22,
          paddingVertical: 12,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: colors.primary,
        }}
      >
        <Text
          style={{
            color: '#FFFFFF',
            fontWeight: '700',
            textAlign: 'center',
            flexShrink: 1,
          }}
        >
          {t('market.checkout.backToMarket')}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
