import { useEffect, useState } from 'react';

import { getAuth } from '@/services/auth';

import { loadTwinData, type TwinData } from './twinForecast';
import type { TwinField } from './twinGeometry';

/** The live view refreshes while the card is on screen. */
export const LIVE_REFRESH_MS = 10 * 60_000;

export type TwinForecastState =
  | { status: 'loading' }
  | { status: 'ready'; data: TwinData; updatedAt: number }
  /** The twin still works without it: next days count as average days. */
  | { status: 'unavailable' };

/** Weather now and next days, and soil moisture, of a garden. */
export function useTwinForecast(field: TwinField | null, language: string) {
  const [state, setState] = useState<TwinForecastState>({ status: 'loading' });

  useEffect(() => {
    if (!field) return;
    let active = true;
    const load = async () => {
      try {
        const auth = await getAuth();
        if (!auth?.token) throw new Error('Not authenticated');
        const data = await loadTwinData(field, auth.token, language);
        if (!active) return;
        if (!data.forecast && !data.live && !data.reading)
          setState((previous) =>
            previous.status === 'ready' ? previous : { status: 'unavailable' },
          );
        else setState({ status: 'ready', data, updatedAt: Date.now() });
      } catch {
        if (active)
          setState((previous) =>
            previous.status === 'ready' ? previous : { status: 'unavailable' },
          );
      }
    };
    setState({ status: 'loading' });
    void load();
    const timer = setInterval(() => void load(), LIVE_REFRESH_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [field, language]);

  return state;
}
