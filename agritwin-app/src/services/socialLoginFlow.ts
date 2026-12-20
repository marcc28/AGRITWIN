import { randomUUID } from 'expo-crypto';
import { getAuthSessionGeneration } from './auth';
import type { SocialLoginProvider } from './complete_social_login';
import type { SocialIntent } from './api_oauth';

const MAX_AGE_MS = 10 * 60 * 1000;
type Flow = {
  session: number;
  provider: SocialLoginProvider;
  intent: SocialIntent;
  expires: number;
  ticket?: string;
};
const pending = new Map<string, Flow>();

/** A callback must belong to a login initiated by this running app instance. */
export function beginSocialLoginFlow(
  provider: SocialLoginProvider,
  intent: SocialIntent,
): string {
  for (const [id, flow] of pending)
    if (flow.expires <= Date.now()) pending.delete(id);
  const id = randomUUID();
  pending.set(id, {
    session: getAuthSessionGeneration(),
    provider,
    intent,
    expires: Date.now() + MAX_AGE_MS,
  });
  return id;
}

export function bindSocialLoginFlow(
  id: unknown,
  provider: string,
  intent: SocialIntent,
  ticket: string,
): boolean {
  if (typeof id !== 'string') return false;
  const flow = pending.get(id);
  if (
    !flow ||
    flow.session !== getAuthSessionGeneration() ||
    flow.expires <= Date.now() ||
    flow.provider !== provider ||
    flow.intent !== intent
  )
    return false;
  if (flow.ticket && flow.ticket !== ticket) return false;
  flow.ticket = ticket;
  return true;
}

export function endSocialLoginFlow(id: string): void {
  pending.delete(id);
}
