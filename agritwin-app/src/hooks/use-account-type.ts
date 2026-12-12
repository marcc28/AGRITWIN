import { useEffect, useState } from 'react';

import { getAuth } from '@/services/auth';

/**
 * The account type of the logged-in user ('client', 'provider' or
 * 'client_provider'). It is `undefined` while it is being read.
 */
export function useAccountType() {
  const [accountType, setAccountType] = useState<string | null | undefined>(
    undefined,
  );

  useEffect(() => {
    let active = true;
    getAuth()
      .then((auth) => {
        if (active) setAccountType(auth?.account_type ?? 'client');
      })
      .catch(() => {
        if (active) setAccountType('client');
      });
    return () => {
      active = false;
    };
  }, []);

  return accountType;
}
