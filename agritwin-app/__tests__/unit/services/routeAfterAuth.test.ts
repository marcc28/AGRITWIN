import { router } from 'expo-router';

import { getFields } from '../../../src/services/api';
import { getAuth } from '../../../src/services/auth';
import { routeAfterAuth } from '../../../src/services/routeAfterAuth';

jest.mock('expo-router', () => ({
  router: {
    replace: jest.fn(),
  },
}));

jest.mock('../../../src/services/api', () => ({
  getFields: jest.fn(),
}));

jest.mock('../../../src/services/auth', () => ({
  getAuth: jest.fn(),
}));

const mockedGetFields = getFields as jest.MockedFunction<typeof getFields>;
const mockedGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;

describe('routeAfterAuth', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetAuth.mockResolvedValue(null);
  });

  it('routes provider accounts to the provider market', async () => {
    mockedGetAuth.mockResolvedValue({
      token: 'provider-token',
      refreshToken: null,
      username: 'provider',
      account_type: 'provider',
    });

    await routeAfterAuth();

    expect(router.replace).toHaveBeenCalledWith('/provider/market');
    expect(mockedGetFields).not.toHaveBeenCalled();
  });

  it('routes a client-provider to the client app, not to the provider market', async () => {
    mockedGetAuth.mockResolvedValue({
      token: 'token',
      refreshToken: null,
      username: 'anna',
      account_type: 'client_provider',
    });
    mockedGetFields.mockResolvedValue([]);

    await routeAfterAuth();

    expect(mockedGetFields).toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/create-field');
    expect(router.replace).not.toHaveBeenCalledWith('/provider/market');
  });

  it('opens create field when the user has no gardens', async () => {
    mockedGetFields.mockResolvedValue([]);
    await routeAfterAuth();
    expect(router.replace).toHaveBeenCalledWith('/create-field');
  });

  it('opens the field selection when the user already has a garden', async () => {
    mockedGetFields.mockResolvedValue([
      {
        id: 3,
        name: 'Hort',
        location: null,
        field_type: null,
        soil_type: null,
        size_m2: null,
        device_count: 0,
      },
    ]);
    await routeAfterAuth();
    expect(router.replace).toHaveBeenCalledWith('/field-selection');
  });
});
