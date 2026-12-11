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

  it('routes provider accounts directly to product management', async () => {
    mockedGetAuth.mockResolvedValue({
      token: 'provider-token',
      refreshToken: null,
      username: 'provider',
      account_type: 'provider',
    });

    await routeAfterAuth();

    expect(router.replace).toHaveBeenCalledWith('/market/product_manager');
    expect(mockedGetFields).not.toHaveBeenCalled();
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
