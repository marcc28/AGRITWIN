import {
  signupProvider,
  type ProviderSignupPayload,
} from '@/services/api_provider';

const payload: ProviderSignupPayload = {
  username: '  Anna  ',
  email: ' ANNA@EXAMPLE.COM ',
  password: 'Password123',
  password_conf: 'Password123',
  account_type: 'provider',
  privacy_terms_accepted: true,
  security_terms_accepted: true,
  tax_id: ' 12345678-l ',
  business_name: '  Granja Anna  ',
  phone: '123456789',
  address: 'Carrer Major 1',
  postal_code: '08001',
  province: 'Barcelona',
  city: null,
};

describe('signupProvider API', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('posts the normalized provider payload and returns the response', async () => {
    const responseData = { user_id: 'user-1', tax_id: '12345678L' };
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue(responseData),
    });

    await expect(signupProvider(payload)).resolves.toEqual(responseData);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/providers',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          ...payload,
          username: 'Anna',
          email: 'anna@example.com',
          tax_id: '12345678L',
          business_name: 'Granja Anna',
        }),
      },
    );
  });

  it('throws the string error detail returned by the API', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: jest.fn().mockResolvedValue({ detail: 'Tax ID already exists' }),
    });

    await expect(signupProvider(payload)).rejects.toThrow(
      'Tax ID already exists',
    );
  });

  it('joins validation messages and ignores entries without messages', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: jest.fn().mockResolvedValue({
        detail: [{ msg: 'Email is invalid' }, {}, { msg: 'Password is short' }],
      }),
    });

    await expect(signupProvider(payload)).rejects.toThrow(
      'Email is invalid\nPassword is short',
    );
  });

  it('uses the fallback when the error body is invalid JSON', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: jest.fn().mockRejectedValue(new Error('Invalid JSON')),
    });

    await expect(signupProvider(payload)).rejects.toThrow(
      "No s'ha pogut crear el compte de proveïdor",
    );
  });

  it('uses the fallback for a non-string detail', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      json: jest.fn().mockResolvedValue({ detail: { error: 'Conflict' } }),
    });

    await expect(signupProvider(payload)).rejects.toThrow(
      "No s'ha pogut crear el compte de proveïdor",
    );
  });

  it('fails during module initialization when the API URL is missing', () => {
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;
    jest.resetModules();

    expect(() => {
      jest.isolateModules(() => {
        require('@/services/api_provider');
      });
    }).toThrow('EXPO_PUBLIC_API_URL is not defined');

    process.env.EXPO_PUBLIC_API_URL = previousUrl;
    jest.resetModules();
  });
});
