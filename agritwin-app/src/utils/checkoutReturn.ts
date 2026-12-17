import { Platform } from 'react-native';

/** Stripe sends the buyer here after a successful payment. */
export const PAYMENT_SUCCESS_URL = 'agritwin://payment-complete';

/** Stripe sends the buyer here when the payment is cancelled. */
export const PAYMENT_CANCEL_URL = 'agritwin://market/basket';

export function checkoutReturnUrls(): {
  success_url: string;
  cancel_url: string;
} {
  const origin =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location?.origin &&
    window.location.origin !== 'null'
      ? window.location.origin
      : '';

  if (origin) {
    return {
      success_url: `${origin}/payment-complete`,
      cancel_url: `${origin}/market/basket`,
    };
  }

  return {
    success_url: PAYMENT_SUCCESS_URL,
    cancel_url: PAYMENT_CANCEL_URL,
  };
}
