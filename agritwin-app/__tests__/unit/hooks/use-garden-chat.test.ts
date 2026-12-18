import { act, renderHook, waitFor } from '@testing-library/react-native';

import { useGardenChat } from '@/hooks/use-garden-chat';
import {
  WaterQuestionError,
  askWaterQuestion,
} from '@/services/api_waterQuestion';
import { clearGardenChats, getGardenChat } from '@/services/gardenChat';

jest.mock('@/services/api_waterQuestion', () => ({
  ...jest.requireActual('@/services/api_waterQuestion'),
  askWaterQuestion: jest.fn(),
}));

const ask = askWaterQuestion as jest.Mock;
const answer = { explanation: 'Water 4 mm on Friday.', simulation: null };

describe('useGardenChat', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearGardenChats();
  });

  it('asks the question in the app language and keeps the answer', async () => {
    ask.mockResolvedValue(answer);
    const { result } = renderHook(() => useGardenChat(8, 'it-IT'));

    await act(async () => {
      await result.current.ask('  Quanta acqua serve?  ');
    });

    expect(ask).toHaveBeenCalledWith(8, 'Quanta acqua serve?', 'it-IT');
    expect(result.current.messages).toEqual([
      expect.objectContaining({ role: 'user', text: 'Quanta acqua serve?' }),
      expect.objectContaining({ role: 'garden', answer }),
    ]);
    expect(result.current.asking).toBe(false);
  });

  it('shows that the garden is thinking while it waits', async () => {
    let resolve: (value: unknown) => void = () => undefined;
    ask.mockReturnValue(new Promise((done) => (resolve = done)));
    const { result } = renderHook(() => useGardenChat(8, 'es'));

    act(() => {
      void result.current.ask('¿Cuánta agua?');
    });
    await waitFor(() => expect(result.current.asking).toBe(true));
    // A second question waits for the first answer.
    await act(async () => {
      await result.current.ask('Otra pregunta');
    });
    expect(ask).toHaveBeenCalledTimes(1);

    await act(async () => resolve(answer));
    expect(result.current.asking).toBe(false);
  });

  it('turns a failed question into an error message', async () => {
    ask.mockRejectedValueOnce(new WaterQuestionError('down', 503));
    ask.mockRejectedValueOnce(new Error('network'));
    ask.mockRejectedValueOnce(new WaterQuestionError('Field not found', 404));
    ask.mockRejectedValueOnce(new WaterQuestionError('Not Found', 404));
    const { result } = renderHook(() => useGardenChat(8, 'en'));

    for (let attempt = 0; attempt < 4; attempt++) {
      await act(async () => {
        await result.current.ask('How much water?');
      });
    }

    const errors = result.current.messages.filter(
      (message) => message.role === 'error',
    );
    expect(errors).toEqual([
      expect.objectContaining({ error: 'weather' }),
      expect.objectContaining({ error: 'generic' }),
      expect.objectContaining({ error: 'notFound' }),
      expect.objectContaining({ error: 'unavailable' }),
    ]);
  });

  it('asks nothing without a garden or a real question', async () => {
    const { result: noGarden } = renderHook(() => useGardenChat(null, 'en'));
    await act(async () => {
      await noGarden.current.ask('How much water?');
    });
    const { result } = renderHook(() => useGardenChat(8, 'en'));
    await act(async () => {
      await result.current.ask('  a ');
    });

    expect(ask).not.toHaveBeenCalled();
    expect(getGardenChat(8)).toEqual([]);
    expect(noGarden.current.messages).toEqual([]);
  });

  it('cuts a question longer than the backend accepts', async () => {
    ask.mockResolvedValue(answer);
    const { result } = renderHook(() => useGardenChat(8, 'en'));

    await act(async () => {
      await result.current.ask('x'.repeat(600));
    });

    expect(ask.mock.calls[0][1]).toHaveLength(500);
  });
});
