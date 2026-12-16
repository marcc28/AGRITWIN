import { savePushToken } from '../../../src/services/api';
import { getAuth } from '../../../src/services/auth';

jest.mock('../../../src/services/auth', () => ({
  getAuth: jest.fn(),
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, init),
}));

const mockedGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;
const TOKEN = 'ExponentPushToken[abc]';

describe('push token api', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetAuth.mockResolvedValue({
      token: 'token',
      refreshToken: null,
      username: 'cinta',
    });
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('saves the token of the phone for the logged-in user', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 204 });

    await savePushToken(TOKEN);

    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/notifications/push-token',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ token: TOKEN }),
        headers: expect.objectContaining({ Authorization: 'Bearer token' }),
      }),
    );
  });

  it('does not call the backend without a session', async () => {
    mockedGetAuth.mockResolvedValueOnce(null);
    global.fetch = jest.fn();

    await expect(savePushToken(TOKEN)).rejects.toThrow('Not authenticated');
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('fails when the backend does not save it', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 422 });

    await expect(savePushToken(TOKEN)).rejects.toThrow(
      'Could not save the push token',
    );
  });
});
