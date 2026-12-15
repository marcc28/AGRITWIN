import {
  getFieldRecommendations,
  refreshFieldRecommendations,
  type Recommendation,
} from '@/services/api_recommendations';

jest.mock('@/services/auth', () => ({
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, init),
}));

const item = (fieldId: number): Recommendation =>
  ({
    id: `rec-${fieldId}`,
    field_id: fieldId,
    category: 'irrigation',
    title: 'Revisa el reg',
    description: 'Humitat baixa',
    severity: 'medium',
    model: 'test-model',
    generated_at: '2026-05-01T10:00:00Z',
    expires_at: '2026-05-08T10:00:00Z',
  }) as Recommendation;

describe('field recommendations api', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('requests recommendations with bearer auth and filters other fields', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [item(7), item(8)],
    }) as jest.Mock;

    await expect(
      getFieldRecommendations('7/unsafe', 'token-123'),
    ).resolves.toEqual([]);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/fields/7%2Funsafe/recommendations',
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          Authorization: 'Bearer token-123',
        },
      },
    );
  });

  it('returns only items that belong to the requested field', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [item(7), item(8)],
    }) as jest.Mock;

    await expect(getFieldRecommendations(7, 'token')).resolves.toEqual([
      item(7),
    ]);
  });

  it('matches field identifiers after converting numeric and string ids', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [{ ...item(7), field_id: '7' }, item(8)],
    }) as jest.Mock;
    await expect(getFieldRecommendations(7, 'token')).resolves.toEqual([
      { ...item(7), field_id: '7' },
    ]);
  });

  it('requests and filters recommendations for one zone', async () => {
    const zoneRecommendation = { ...item(7), zone_id: 3 };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [zoneRecommendation, { ...item(7), zone_id: 4 }],
    }) as jest.Mock;

    await expect(getFieldRecommendations(7, 'token', 'ca', 3)).resolves.toEqual(
      [zoneRecommendation],
    );
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/field/7/zona/3?language=ca',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('refreshes recommendations for the requested zone and language', async () => {
    const zoneRecommendation = { ...item(7), zone_id: 3 };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [zoneRecommendation, { ...item(8), zone_id: 3 }],
    }) as jest.Mock;

    await expect(
      refreshFieldRecommendations('7/field', 'token', 'ca', '3/zone'),
    ).resolves.toEqual([]);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/field/7%2Ffield/zona/3%2Fzone/recomanacions/refresh?language=ca',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('refreshes recommendations for the whole field at the Catalan route', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => [item(7)],
    }) as jest.Mock;

    await expect(
      refreshFieldRecommendations(7, 'token', 'ca'),
    ).resolves.toEqual([item(7)]);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/field/7/recomanacions/refresh?language=ca',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('validates unsuccessful and malformed refresh responses', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ detail: [{ msg: 'bad request' }] }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ recommendations: [] }),
      }) as jest.Mock;

    await expect(refreshFieldRecommendations(7, 'token')).rejects.toThrow(
      'No s’han pogut actualitzar les recomanacions',
    );
    await expect(refreshFieldRecommendations(7, 'token')).rejects.toThrow(
      'La resposta de les recomanacions no és vàlida',
    );
  });

  it('throws the API detail for an unsuccessful response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: 'Field not found' }),
    }) as jest.Mock;

    await expect(getFieldRecommendations(7, 'token')).rejects.toThrow(
      'Field not found',
    );
  });

  it('uses a fallback error when the API error detail is not text', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ detail: [{ msg: 'bad request' }] }),
    }) as jest.Mock;

    await expect(getFieldRecommendations(7, 'token')).rejects.toThrow(
      'Error obtenint les recomanacions del camp',
    );
  });

  it('rejects malformed successful responses', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ recommendations: [] }),
    }) as jest.Mock;

    await expect(getFieldRecommendations(7, 'token')).rejects.toThrow(
      'La resposta de les recomanacions no és vàlida',
    );
  });

  it('requires the public API URL at module initialization', () => {
    const configuredUrl = process.env.EXPO_PUBLIC_API_URL;
    delete process.env.EXPO_PUBLIC_API_URL;
    try {
      expect(() =>
        jest.isolateModules(() => require('@/services/api_recommendations')),
      ).toThrow('EXPO_PUBLIC_API_URL is not defined');
    } finally {
      if (configuredUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
      else process.env.EXPO_PUBLIC_API_URL = configuredUrl;
    }
  });
});
