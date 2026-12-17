import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

import CheckoutForm from '@/components/checkout-form.native';
import { authenticatedFetch, getAuth } from '@/services/auth';
import * as WebBrowser from 'expo-web-browser';

jest.mock('expo-web-browser', () => ({
  openBrowserAsync: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: jest.fn() }),
}));

jest.mock('@/services/auth', () => ({
  getAuth: jest.fn(),
  authenticatedFetch: jest.fn((input: RequestInfo | URL, init?: RequestInit) =>
    global.fetch(input, init),
  ),
}));

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match, name) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return { useTranslation: () => ({ t }) };
});

const mockFetch = jest.fn();
const mockOpenBrowser = jest.mocked(WebBrowser.openAuthSessionAsync);
const mockGetAuth = jest.mocked(getAuth);
const mockAuthenticatedFetch = jest.mocked(authenticatedFetch);
let mockAlert: jest.SpyInstance;

const checkoutResponse = {
  url: 'https://checkout.stripe.com/session',
};

describe('CheckoutForm native (Stripe Hosted Checkout)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAlert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com/';
    global.fetch = mockFetch as typeof fetch;
    mockGetAuth.mockResolvedValue({
      token: 'test-token',
      refreshToken: null,
      username: 'test-user',
    });
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => checkoutResponse,
    });
    mockOpenBrowser.mockResolvedValue({
      type: 'dismiss',
    } as Awaited<ReturnType<typeof WebBrowser.openAuthSessionAsync>>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('creates an authenticated checkout session and opens Stripe', async () => {
    const screen = render(
      <CheckoutForm productId="42" quantity={3} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockOpenBrowser).toHaveBeenCalledWith(
        checkoutResponse.url,
        'agritwin://payment-complete',
      ),
    );
    expect(mockGetAuth).toHaveBeenCalled();
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/payments/checkout-session',
      expect.objectContaining({
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test-token',
        },
        body: JSON.stringify({
          items: [{ productId: '42', quantity: 3 }],
          success_url: 'agritwin://payment-complete',
          cancel_url: 'agritwin://market/basket',
        }),
      }),
      'test-token',
    );
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeEnabled();
    expect(mockAlert).not.toHaveBeenCalled();
  });

  it('does not request checkout when disabled', () => {
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled />,
    );

    expect(screen.getByRole('button', { name: 'Comprar' })).toBeDisabled();
    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));
    expect(mockGetAuth).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('reports missing API configuration without making a request', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Falta configurar l’URL de l’API.',
      ),
    );
    expect(mockGetAuth).not.toHaveBeenCalled();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('requires an authenticated user', async () => {
    mockGetAuth.mockResolvedValueOnce(null);
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Inicia sessió per poder comprar.',
      ),
    );
    expect(mockFetch).not.toHaveBeenCalled();
    expect(mockOpenBrowser).not.toHaveBeenCalled();
  });

  it('reports server errors and restores the button', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 409,
      json: async () => ({ detail: 'Estoc insuficient' }),
    });
    const screen = render(
      <CheckoutForm productId="42" quantity={3} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Estoc insuficient',
      ),
    );
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeEnabled();
    expect(mockOpenBrowser).not.toHaveBeenCalled();
  });

  it('uses the server message when its detail is not text', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 422,
      json: async () => ({
        detail: { error: 'invalid' },
        message: 'Invalid order',
      }),
    });
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Invalid order',
      ),
    );
  });

  it('uses the HTTP status when the server error has no text', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 502,
      json: async () => ({ detail: { error: 'invalid' } }),
    });
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Error HTTP 502',
      ),
    );
  });

  it('does not open Stripe when the response has no checkout URL', async () => {
    mockFetch.mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        "El servidor no ha retornat l'URL de Stripe.",
      ),
    );
    expect(mockOpenBrowser).not.toHaveBeenCalled();
  });

  it('normalizes an API URL with a trailing slash', async () => {
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalled());
    expect(mockAuthenticatedFetch).toHaveBeenCalledWith(
      'https://api.example.com/api/v1/payments/checkout-session',
      expect.any(Object),
      'test-token',
    );
  });

  it('handles network errors and permits retry', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Connexió rebutjada'));
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'Connexió rebutjada',
      ),
    );
    expect(screen.getByRole('button', { name: 'Comprar' })).toBeEnabled();
  });

  it('ignores a second press while the checkout session is being prepared', async () => {
    let resolveFetch: ((value: Response) => void) | undefined;
    mockFetch.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFetch = resolve;
      }),
    );
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));
    fireEvent.press(
      screen.getByRole('button', { name: 'Preparant pagament…' }),
    );

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

    resolveFetch?.({
      ok: true,
      json: async () => checkoutResponse,
    } as Response);
    await waitFor(() => expect(mockOpenBrowser).toHaveBeenCalled());
  });

  it('uses a fallback message for unexpected failures', async () => {
    mockFetch.mockRejectedValueOnce('network failure');
    const screen = render(
      <CheckoutForm productId="42" quantity={1} disabled={false} />,
    );

    fireEvent.press(screen.getByRole('button', { name: 'Comprar' }));

    await waitFor(() =>
      expect(mockAlert).toHaveBeenCalledWith(
        'Error de pagament',
        'No s’ha pogut iniciar el pagament.',
      ),
    );
  });
});
