import {
  beginSocialLoginFlow,
  bindSocialLoginFlow,
  endSocialLoginFlow,
} from '@/services/socialLoginFlow';

import { getAuthSessionGeneration } from '@/services/auth';
jest.mock('@/services/auth', () => ({
  getAuthSessionGeneration: jest.fn(() => 0),
}));

jest.mock('expo-crypto', () => ({ randomUUID: () => 'dummy-test-flow' }));

describe('native OAuth callback correlation', () => {
  beforeEach(() => (getAuthSessionGeneration as jest.Mock).mockReturnValue(0));
  afterEach(() => {
    endSocialLoginFlow('dummy-test-flow');
    jest.restoreAllMocks();
  });

  it('accepts a user-initiated flow and the same ticket through both native completion paths', () => {
    const id = beginSocialLoginFlow('google', 'login');
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket-1')).toBe(true);
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket-1')).toBe(true);
  });

  it('rejects unsolicited or malformed flow identifiers', () => {
    expect(bindSocialLoginFlow(undefined, 'google', 'login', 'ticket')).toBe(
      false,
    );
    expect(
      bindSocialLoginFlow(['dummy-test-flow'], 'google', 'login', 'ticket'),
    ).toBe(false);
    expect(
      bindSocialLoginFlow('not-initiated', 'google', 'login', 'ticket'),
    ).toBe(false);
  });

  it('binds completion to the requested provider and intent', () => {
    const id = beginSocialLoginFlow('google', 'login');
    expect(bindSocialLoginFlow(id, 'facebook', 'login', 'ticket')).toBe(false);
    expect(bindSocialLoginFlow(id, 'google', 'signup', 'ticket')).toBe(false);
  });

  it('rejects substitution of a different ticket in a flow already completing', () => {
    const id = beginSocialLoginFlow('google', 'login');
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket-1')).toBe(true);
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket-2')).toBe(false);
  });

  it('rejects an expired flow', () => {
    const time = jest.spyOn(Date, 'now').mockReturnValue(1000);
    const id = beginSocialLoginFlow('google', 'login');
    time.mockReturnValue(1000 + 10 * 60 * 1000);
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket')).toBe(false);
  });

  it('rejects callbacks after the auth session ends or is cancelled', () => {
    const id = beginSocialLoginFlow('google', 'login');
    endSocialLoginFlow(id);
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket')).toBe(false);
  });
  it('rejects a pending OAuth callback after logout or account replacement', () => {
    const id = beginSocialLoginFlow('google', 'login');
    (getAuthSessionGeneration as jest.Mock).mockReturnValue(1);
    expect(bindSocialLoginFlow(id, 'google', 'login', 'ticket')).toBe(false);
  });
});
