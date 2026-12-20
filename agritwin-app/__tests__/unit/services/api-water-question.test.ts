import { getAuth } from '../../../src/services/auth';
import {
  answerLanguage,
  askWaterQuestion,
  WaterQuestionError,
} from '../../../src/services/api_waterQuestion';

jest.mock('../../../src/services/auth', () => ({
  getAuth: jest.fn(),
  authenticatedFetch: (input: RequestInfo | URL, init?: RequestInit) =>
    fetch(input, init),
}));

const mockedGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;

describe('water question api', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockedGetAuth.mockResolvedValue({
      token: 'token',
      refreshToken: null,
      username: 'giuseppe',
    });
  });

  it('maps the app language to an answer language', () => {
    expect(answerLanguage('es-ES')).toBe('es');
    expect(answerLanguage('CA')).toBe('ca');
    expect(answerLanguage('it')).toBe('it');
    expect(answerLanguage('fr')).toBe('en');
    expect(answerLanguage(undefined)).toBe('en');
  });

  it('throws when there is no token', async () => {
    mockedGetAuth.mockResolvedValueOnce(null);
    global.fetch = jest.fn();

    await expect(
      askWaterQuestion(3, 'Quanta aigua?', 'ca'),
    ).rejects.toMatchObject({
      message: 'Not authenticated',
      status: 401,
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('posts the question with the user language', async () => {
    const answer = { intent: 'no_irrigation', explanation: 'ok' };
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => answer,
    });

    await expect(
      askWaterQuestion(3, '  Cosa succede se non irrigo?  ', 'it-IT'),
    ).resolves.toEqual(answer);
    expect(global.fetch).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/fields/3/water-question',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer token',
        },
        body: JSON.stringify({
          question: 'Cosa succede se non irrigo?',
          lang: 'it',
        }),
      },
    );
  });

  it('keeps the status of a failed request', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ detail: 'Weather service unavailable' }),
    });

    const error = await askWaterQuestion(3, 'Quanta aigua?', 'ca').catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(WaterQuestionError);
    expect(error).toMatchObject({
      status: 503,
      message: 'Weather service unavailable',
    });
  });

  it('copes with an error without a JSON body', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new Error('not json');
      },
    });

    await expect(
      askWaterQuestion(3, 'Quanta aigua?', 'ca'),
    ).rejects.toMatchObject({
      status: 502,
      message: '',
    });
  });
});
