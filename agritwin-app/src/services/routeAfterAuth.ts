import { router } from 'expo-router';

import { getFields } from './api';
import { getAuth } from './auth';

export async function routeAfterAuth() {
  const auth = await getAuth();
  if (auth?.account_type === 'provider') {
    router.replace('/market/product_manager');
    return;
  }

  const fields = await getFields();
  if (fields.length === 0) {
    router.replace('/create-field');
    return;
  }
  router.replace('/field-selection');
}
