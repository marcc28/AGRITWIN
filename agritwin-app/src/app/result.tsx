import { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { styles } from '../styles/result.styles';
import { useTranslation } from 'react-i18next';

export default function PaymentResultScreen() {
  const { t } = useTranslation();
  const { session_id } = useLocalSearchParams<{ session_id?: string }>();
  const router = useRouter();
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    setChecking(false);
  }, []);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: styles.screen.backgroundColor }}
      contentContainerStyle={[styles.screen, { flexGrow: 1 }]}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name="checkmark-circle" size={76} color="#2E8B57" />
        </View>

        <Text style={styles.title}>{t('market.result.thanks')}</Text>

        <Text style={styles.subtitle}>{t('market.result.stripeReturn')}</Text>

        {checking ? (
          <Text style={styles.message}>{t('market.result.checking')}</Text>
        ) : session_id ? (
          <View style={styles.statusBox}>
            <Ionicons
              name="checkmark-circle-outline"
              size={22}
              color="#2E8B57"
            />
            <Text style={styles.statusText}>
              {t('market.result.sessionOk')}
            </Text>
          </View>
        ) : (
          <View style={styles.warningBox}>
            <Ionicons name="alert-circle-outline" size={22} color="#B7791F" />
            <Text style={styles.warningText}>
              {t('market.result.sessionMissing')}
            </Text>
          </View>
        )}

        <Text style={styles.message}>{t('market.result.body')}</Text>

        <Pressable
          style={styles.button}
          onPress={() => router.replace('/app/market')}
        >
          <Ionicons name="home-outline" size={20} color="#FFFFFF" />
          <Text style={styles.buttonText}>{t('market.come_to_merkat')}</Text>
        </Pressable>

        <Text style={styles.footer}>{t('market.result.footer')}</Text>
      </View>
    </ScrollView>
  );
}
