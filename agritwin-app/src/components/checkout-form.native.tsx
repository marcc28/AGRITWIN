import { Alert } from 'react-native';
import { useState } from 'react';
import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { authenticatedFetch, getAuth } from '@/services/auth';
import { checkoutReturnUrls } from '@/utils/checkoutReturn';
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
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function openCheckout(): Promise<void> {
    if (disabled || loading) return;
    const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

    if (!apiUrl) {
      Alert.alert(t('market.checkout.error'), t('market.checkout.missingApi'));
      return;
    }

    setLoading(true);

    try {
      const auth = await getAuth();
      if (!auth?.token) {
        throw new Error(t('market.checkout.signIn'));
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
            ...checkoutReturnUrls(),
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
        throw new Error(t('market.checkout.noStripeUrl'));
      }

      const { success_url: returnUrl } = checkoutReturnUrls();
      const result = await WebBrowser.openAuthSessionAsync(data.url, returnUrl);
      if (result.type === 'success') {
        router.replace('/payment-complete');
      }
    } catch (error) {
      Alert.alert(
        t('market.checkout.error'),
        error instanceof Error
          ? t(error.message)
          : t('market.checkout.startFailed'),
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <CheckoutButton
      onPress={openCheckout}
      disabled={disabled || loading}
      title={
        loading ? t('market.checkout.preparing') : t('market.checkout.buy')
      }
    />
  );
}
