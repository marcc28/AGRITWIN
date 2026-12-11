const API_URL = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');

if (!API_URL) {
  throw new Error('EXPO_PUBLIC_API_URL is not defined');
}

export type ProviderSignupPayload = {
  username: string;
  email: string;
  password: string;
  password_conf: string;
  account_type: 'provider' | 'client_provider';
  privacy_terms_accepted: boolean;
  security_terms_accepted: boolean;
  tax_id: string;
  business_name: string;
  description?: string | null;
  phone: string;
  address: string;
  postal_code: string;
  city?: string | null;
  province: string;
};

export type ProviderSignupResponse = {
  user_id: string;
  tax_id: string;
  business_name: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  province: string | null;
  created_at: string;
};

export async function signupProvider(
  payload: ProviderSignupPayload,
): Promise<ProviderSignupResponse> {
  const response = await fetch(`${API_URL}/api/v1/providers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      ...payload,
      username: payload.username.trim(),
      email: payload.email.trim().toLowerCase(),
      tax_id: payload.tax_id.trim().toUpperCase().replace(/[\s-]/g, ''),
      business_name: payload.business_name.trim(),
      phone: payload.phone.trim(),
      address: payload.address.trim(),
      postal_code: payload.postal_code.trim(),
      city: payload.city?.trim() || null,
      province: payload.province.trim(),
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const detail = data?.detail;

    // FastAPI pot retornar un string o una llista d'errors de validació.
    const message = Array.isArray(detail)
      ? detail
          .map((item: { msg?: string }) => item.msg)
          .filter(Boolean)
          .join('\n')
      : typeof detail === 'string'
        ? detail
        : "No s'ha pogut crear el compte de proveïdor";

    throw new Error(message);
  }

  return data as ProviderSignupResponse;
}
