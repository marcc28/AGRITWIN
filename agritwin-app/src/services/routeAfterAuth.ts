import { router } from 'expo-router';

import { isProviderAccount, PROVIDER_MARKET_ROUTE } from './accountType';
import { getFields } from './api';
import { getAuth } from './auth';

export async function routeAfterAuth() {
  const auth = await getAuth();
  if (isProviderAccount(auth?.account_type)) {
    // A provider lands on the market, without gardens.
    router.replace(PROVIDER_MARKET_ROUTE);
    return;
  }

  const fields = await getFields();
  if (fields.length === 0) {
    router.replace('/create-field');
    return;
  }
  router.replace('/field-selection');
}
