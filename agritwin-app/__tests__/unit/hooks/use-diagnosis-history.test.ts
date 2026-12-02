import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useDiagnosisHistory } from '@/hooks/use-diagnosis-history';
import {
  getDiagnosisHistory,
  type StoredDiagnosis,
} from '@/services/api_diagnosis';

jest.mock('@/services/api_diagnosis', () => ({
  getDiagnosisHistory: jest.fn(),
}));

const mockedGetHistory = getDiagnosisHistory as jest.MockedFunction<
  typeof getDiagnosisHistory
>;

function diagnosis(id: number): StoredDiagnosis {
  return {
    id,
    field_id: 4,
    created_at: '2026-11-30T10:00:00',
    healthy: true,
    name: `Planta ${id}`,
    confidence: null,
    advice: null,
    water: 'ok',
    light: 'ok',
    harvest: 'unknown',
    provider: 'gemini',
  };
}

describe('useDiagnosisHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not ask for the history when there is no garden', async () => {
    const { result } = renderHook(() => useDiagnosisHistory(null));

    await waitFor(() =>
      expect(result.current).toMatchObject({ status: 'success', data: [] }),
    );
    expect(mockedGetHistory).not.toHaveBeenCalled();
  });

  it('loads the history of the garden', async () => {
    mockedGetHistory.mockResolvedValue([diagnosis(2), diagnosis(1)]);

    const { result } = renderHook(() => useDiagnosisHistory(4));

    expect(result.current.status).toBe('loading');
    await waitFor(() => expect(result.current.status).toBe('success'));
    expect(result.current.data.map((item) => item.id)).toEqual([2, 1]);
    expect(mockedGetHistory).toHaveBeenCalledWith(4);
  });

  it('shows an empty garden as an empty list', async () => {
    mockedGetHistory.mockResolvedValue([]);

    const { result } = renderHook(() => useDiagnosisHistory(4));

    await waitFor(() =>
      expect(result.current).toMatchObject({ status: 'success', data: [] }),
    );
  });

  it('adds a new diagnosis at the top', async () => {
    mockedGetHistory.mockResolvedValue([diagnosis(1)]);
    const { result } = renderHook(() => useDiagnosisHistory(4));
    await waitFor(() => expect(result.current.status).toBe('success'));

    act(() => result.current.add(diagnosis(2)));

    await waitFor(() =>
      expect(result.current.data.map((item) => item.id)).toEqual([2, 1]),
    );
  });

  it('reports an error and loads again on retry', async () => {
    mockedGetHistory.mockRejectedValueOnce(new Error('Field not found'));

    const { result } = renderHook(() => useDiagnosisHistory(4));

    await waitFor(() => expect(result.current.status).toBe('error'));

    mockedGetHistory.mockResolvedValue([diagnosis(1)]);
    await act(async () => {
      await result.current.retry();
    });

    expect(result.current).toMatchObject({ status: 'success' });
    expect(result.current.data).toHaveLength(1);
  });
});
