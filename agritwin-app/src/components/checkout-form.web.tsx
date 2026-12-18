import { useState } from 'react';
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
  const [loading, setLoading] = useState(false);

  async function openCheckout(): Promise<void> {
    if (disabled || loading) return;

    const apiUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

    if (!apiUrl) {
      window.alert(t('market.checkout.missingApi'));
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

      if (!data.url) {
        throw new Error(t('market.checkout.noStripeUrl'));
      }

      // Stripe sends the browser back to the payment completed screen.
      window.location.assign(data.url);
    } catch (error) {
      window.alert(
        error instanceof Error
          ? t(error.message)
          : t('market.checkout.startFailed'),
      );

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
