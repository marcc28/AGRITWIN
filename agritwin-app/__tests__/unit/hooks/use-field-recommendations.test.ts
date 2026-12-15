import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useFieldRecommendations } from '@/hooks/use-field-recommendations';
import {
  getFieldRecommendations,
  refreshFieldRecommendations,
  type Recommendation,
} from '@/services/api_recommendations';
import { getAuth } from '@/services/auth';
import { queryClient } from '@/services/queryClient';

jest.mock('@/services/api_recommendations', () => ({
  getFieldRecommendations: jest.fn(),
  refreshFieldRecommendations: jest.fn(),
}));

jest.mock('@/services/auth', () => ({
  getAuth: jest.fn(),
}));

const mockedGetRecommendations = getFieldRecommendations as jest.MockedFunction<
  typeof getFieldRecommendations
>;
const mockedRefreshRecommendations =
  refreshFieldRecommendations as jest.MockedFunction<
    typeof refreshFieldRecommendations
  >;
const mockedGetAuth = getAuth as jest.MockedFunction<typeof getAuth>;

const recommendation = {
  id: 'rec-1',
  field_id: 4,
} as Recommendation;

describe('useFieldRecommendations', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    queryClient.clear();
    mockedGetAuth.mockResolvedValue({ token: 'user-token' } as Awaited<
      ReturnType<typeof getAuth>
    >);
  });

  it('does not request recommendations when there is no field', async () => {
    const { result } = renderHook(() => useFieldRecommendations(null));

    await waitFor(() => {
      expect(result.current).toMatchObject({
        status: 'success',
        data: [],
        retry: expect.any(Function),
        refresh: expect.any(Function),
        refreshing: false,
      });
    });
    expect(mockedGetAuth).not.toHaveBeenCalled();
    expect(mockedGetRecommendations).not.toHaveBeenCalled();
  });

  it('loads recommendations with the current auth token', async () => {
    mockedGetRecommendations.mockResolvedValue([recommendation]);

    const { result } = renderHook(() => useFieldRecommendations(4));

    expect(result.current.status).toBe('loading');
    await waitFor(() => {
      expect(result.current).toMatchObject({
        status: 'success',
        data: [recommendation],
      });
    });
    expect(mockedGetRecommendations).toHaveBeenCalledWith(
      4,
      'user-token',
      'ca',
    );
  });

  it('sets an error when there is no auth token', async () => {
    mockedGetAuth.mockResolvedValue(
      null as Awaited<ReturnType<typeof getAuth>>,
    );

    const { result } = renderHook(() => useFieldRecommendations(4));

    await waitFor(() => expect(result.current.status).toBe('error'));
    expect(mockedGetRecommendations).not.toHaveBeenCalled();
  });

  it('sets an error when the request fails and retries successfully', async () => {
    mockedGetRecommendations
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce([recommendation]);

    const { result } = renderHook(() => useFieldRecommendations(4));

    await waitFor(() => expect(result.current.status).toBe('error'));

    await act(async () => {
      await result.current.retry();
    });

    expect(result.current).toMatchObject({
      status: 'success',
      data: [recommendation],
    });
    expect(mockedGetRecommendations).toHaveBeenCalledTimes(2);
  });

  it('fetches again when the selected field changes', async () => {
    mockedGetRecommendations.mockResolvedValue([recommendation]);

    const { result, rerender } = renderHook(
      ({ fieldId }: { fieldId: number }) => useFieldRecommendations(fieldId),
      { initialProps: { fieldId: 4 } },
    );
    await waitFor(() => expect(result.current.status).toBe('success'));

    rerender({ fieldId: 5 });

    await waitFor(() => {
      expect(mockedGetRecommendations).toHaveBeenLastCalledWith(
        5,
        'user-token',
        'ca',
      );
    });
    expect(mockedGetRecommendations).toHaveBeenCalledTimes(2);
  });

  it('refreshes recommendations for a zone and updates the matching cache', async () => {
    const refreshed = [{ ...recommendation, zone_id: 9 }];
    mockedRefreshRecommendations.mockResolvedValue(refreshed);
    const setQueryData = jest.spyOn(queryClient, 'setQueryData');
    const { result } = renderHook(() =>
      useFieldRecommendations(4, 'ca', 9),
    );

    await act(async () => {
      await result.current.refresh();
    });

    expect(mockedRefreshRecommendations).toHaveBeenCalledWith(
      4,
      'user-token',
      'ca',
      9,
    );
    expect(setQueryData).toHaveBeenCalledWith(
      expect.any(Array),
      refreshed,
    );
    expect(result.current.refreshing).toBe(false);
  });

  it('shows the refreshed recommendation content when the request completes', async () => {
    const refreshed = [{ ...recommendation, title: 'Nou consell' }];
    mockedGetRecommendations.mockResolvedValue([recommendation]);
    mockedRefreshRecommendations.mockResolvedValue(refreshed);
    const { result } = renderHook(() => useFieldRecommendations(4));

    await waitFor(() =>
      expect(result.current.data).toEqual([recommendation]),
    );
    await act(async () => {
      await result.current.refresh();
    });

    await waitFor(() => expect(result.current.data).toEqual(refreshed));
  });

  it('rejects refresh when the session is missing and resets its status', async () => {
    mockedGetAuth.mockResolvedValue(
      null as Awaited<ReturnType<typeof getAuth>>,
    );
    const { result } = renderHook(() => useFieldRecommendations(4));

    await expect(result.current.refresh()).rejects.toThrow('Not authenticated');
    expect(result.current.refreshing).toBe(false);
    expect(mockedRefreshRecommendations).not.toHaveBeenCalled();
  });
});
