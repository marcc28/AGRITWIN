import { completeSocialLogin } from '@/services/complete_social_login';
import { exchangeGoogleLoginTicket } from '@/services/api_oauth';
import { getAuthSessionGeneration, setAuth } from '@/services/auth';
import { routeAfterAuth } from '@/services/routeAfterAuth';
import { router } from 'expo-router';

jest.mock('@/services/api_oauth', () => ({
  exchangeGoogleLoginTicket: jest.fn(),
  exchangeFacebookLoginTicket: jest.fn(),
  exchangeXLoginTicket: jest.fn(),
}));
jest.mock('@/services/auth', () => ({
  getAuthSessionGeneration: jest.fn(() => 0),
  setAuth: jest.fn(),
}));
jest.mock('@/services/routeAfterAuth', () => ({ routeAfterAuth: jest.fn() }));
jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));

it.each([
  {
    username: 'old-user',
    access_token: 'old-access',
    refresh_token: 'old-refresh',
  },
  {
    signup_token: 'old-signup',
    name: 'Old user',
    email: 'dummy@example.invalid',
  },
])(
  'rejects late login/signup completion after the session changes',
  async (result) => {
    jest.clearAllMocks();
    (getAuthSessionGeneration as jest.Mock).mockReturnValue(0);
    let finish!: (value: typeof result) => void;
    (exchangeGoogleLoginTicket as jest.Mock).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const completion = completeSocialLogin('google', 'dummy-late-ticket');
    (getAuthSessionGeneration as jest.Mock).mockReturnValue(1);
    finish(result);
    await expect(completion).rejects.toThrow('oauth.failed');
    expect(setAuth).not.toHaveBeenCalled();
    expect(router.replace).not.toHaveBeenCalled();
    expect(routeAfterAuth).not.toHaveBeenCalled();
  },
);
