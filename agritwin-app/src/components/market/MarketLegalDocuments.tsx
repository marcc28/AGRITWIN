import { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import LegalDocumentContent from '@/components/LegalDocumentContent';
import {
  getPrivacyPolicy,
  getSecurityPolicy,
  type LegalDocument,
} from '@/services/api';

type Palette = {
  primary: string;
  text: string;
  textSecondary: string;
  surface: string;
  border: string;
};

type Props = Readonly<{
  palette: Palette;
}>;

/** The privacy notice and the security policy, already stored by the app. */
export default function MarketLegalDocuments({ palette }: Props) {
  const { t } = useTranslation();
  const [document, setDocument] = useState<LegalDocument | null>(null);
  const [loading, setLoading] = useState<'privacy' | 'security' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (type: 'privacy' | 'security') => {
    setError(null);
    setLoading(type);
    try {
      const loaded =
        type === 'privacy'
          ? await getPrivacyPolicy()
          : await getSecurityPolicy();
      setDocument(loaded);
    } catch {
      setError(t('signup.legal.loadError'));
    } finally {
      setLoading(null);
    }
  };

  return (
    <View>
      <Text
        style={{ color: palette.textSecondary, fontSize: 14, lineHeight: 20 }}
      >
        {t('market.productManager.termsDescription')}
      </Text>

      <Pressable
        accessibilityRole="button"
        testID="legal-privacy"
        onPress={() => void open('privacy')}
        style={{
          marginTop: 16,
          minHeight: 48,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.surface,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
        }}
      >
        {loading === 'privacy' ? (
          <ActivityIndicator color={palette.primary} />
        ) : (
          <Text style={{ color: palette.primary, fontWeight: '700' }}>
            {t('signup.legal.privacy')}
          </Text>
        )}
      </Pressable>

      <Pressable
        accessibilityRole="button"
        testID="legal-security"
        onPress={() => void open('security')}
        style={{
          marginTop: 10,
          minHeight: 48,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.surface,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 16,
        }}
      >
        {loading === 'security' ? (
          <ActivityIndicator color={palette.primary} />
        ) : (
          <Text style={{ color: palette.primary, fontWeight: '700' }}>
            {t('signup.legal.security')}
          </Text>
        )}
      </Pressable>

      {error ? (
        <Text style={{ marginTop: 10, color: palette.textSecondary }}>
          {error}
        </Text>
      ) : null}

      <Modal
        visible={document !== null}
        animationType="slide"
        onRequestClose={() => setDocument(null)}
      >
        <View
          style={{ flex: 1, backgroundColor: palette.surface, padding: 20 }}
        >
          <ScrollView>
            <LegalDocumentContent content={document?.content ?? ''} />
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={() => setDocument(null)}
            style={{
              marginTop: 16,
              minHeight: 48,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.primary,
            }}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
              {t('signup.legal.close')}
            </Text>
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}
