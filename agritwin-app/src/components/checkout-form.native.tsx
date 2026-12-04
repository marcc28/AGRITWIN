import { Alert, Appearance } from 'react-native';
import { useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { useTranslation } from 'react-i18next';

import { authenticatedFetch, getAuth } from '@/services/auth';
import CheckoutButton from './checkout-button';

type CheckoutFormProps = {
  productId: string;
  quantity: number;
  disabled?: boolean;
};

export default function CheckoutForm({
  productId,
  quantity,
  disabled = false,
}: CheckoutFormProps) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);

  async function openCheckout(): Promise<void> {
    if (disabled || loading) return;
    let openedCheckout = false;

    const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

    if (!apiUrl) {
      Alert.alert(t('market.checkout.error'), t('market.checkout.missingApi'));
      return;
    }

    setLoading(true);

    try {
      const auth = await getAuth();
      if (!auth?.token) {
        throw new Error('Inicia sessió per poder comprar.');
      }

      const response = await authenticatedFetch(
        `${apiUrl}/api/v1/payments/checkout-session`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
          },
          body: JSON.stringify({
            items: [{ productId, quantity }],
          }),
        },
        auth.token,
      );

      const data = await response.json();

      if (!response.ok) {
        const detail =
          typeof data.detail === 'string'
            ? data.detail
            : typeof data.message === 'string'
              ? data.message
              : null;
        throw new Error(detail ?? `Error HTTP ${response.status}`);
      }

      if (typeof data.url !== 'string' || !data.url) {
        throw new Error("El servidor no ha retornat l'URL de Stripe.");
      }

      // The hosted session uses the same success and cancel pages as web.
      openedCheckout = true;
      await WebBrowser.openBrowserAsync(data.url);
    } catch (error) {
      Alert.alert(
        t('market.checkout.error'),
        error instanceof Error ? error.message : t('market.checkout.startFailed'),
      );
    } finally {
      // Restore the app appearance after returning from the system browser.
      setLoading(false);
    }
  }

  return (
    <CheckoutButton
      onPress={openCheckout}
      disabled={disabled || loading}
      title={loading ? t('market.checkout.preparing') : t('market.checkout.buy')}
    />
  );
}
