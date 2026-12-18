import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { Keyboard, KeyboardAvoidingView } from 'react-native';
import { router } from 'expo-router';

import GardenChatScreen from '@/app/garden-chat';
import type { TwinField } from '@/digital-twin/twinGeometry';
import { useCurrentField } from '@/hooks/use-current-field';
import {
  WaterQuestionError,
  askWaterQuestion,
  type WaterAnswer,
} from '@/services/api_waterQuestion';
import { clearGardenChats } from '@/services/gardenChat';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
    i18n: { resolvedLanguage: 'it', language: 'it' },
  }),
}));
jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    canGoBack: jest.fn(),
    push: jest.fn(),
  },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/hooks/use-current-field', () => ({ useCurrentField: jest.fn() }));
jest.mock('@/services/api_waterQuestion', () => ({
  ...jest.requireActual('@/services/api_waterQuestion'),
  askWaterQuestion: jest.fn(),
}));

// The 3D card is tested on its own: here it shows the days it would play.
const twinField = {
  id: 8,
  zones: [{ id: '7' }],
} as unknown as TwinField;
jest.mock('@/digital-twin/DigitalTwinCard', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    DigitalTwinCard: ({
      fieldId,
      scenarioDays,
      onDayChange,
      place,
    }: {
      fieldId: number;
      scenarioDays: (field: TwinField) => { date: string }[];
      onDayChange: (offset: number) => void;
      place: string;
    }) => {
      const days = scenarioDays(twinField);
      return (
        <Text
          testID="chat-twin"
          accessibilityHint={place}
          onPress={() => onDayChange(1)}
        >
          {`${fieldId}:${days.length}:${days[0]?.date}`}
        </Text>
      );
    },
  };
});

const ask = askWaterQuestion as jest.Mock;
const currentField = useCurrentField as jest.Mock;

function answerOf(days: number, start: string, text: string): WaterAnswer {
  return {
    question: 'q',
    language: 'it',
    intent: 'no_irrigation',
    explanation_source: 'gemini',
    explanation: text,
    scenario: null,
    rain_comparison: null,
    simulation:
      days === 0
        ? null
        : ({
            field_id: 8,
            status: 'ok',
            simulated_data: true,
            forecast_attribution: 'Weather data by Open-Meteo.com',
            zones: [
              {
                zone_id: 7,
                is_whole_field: false,
                days: Array.from({ length: days }, (_, index) => ({
                  date: `${start.slice(0, -1)}${index + 1}`,
                  soil_moisture_percent: 50,
                  ks: 1,
                  rain_mm: 0,
                  rain_probability_percent: 0,
                  temperature_max_c: 25,
                  temperature_min_c: 12,
                })),
              },
            ],
          } as unknown as WaterAnswer['simulation']),
  };
}

async function sendQuestion(text: string) {
  fireEvent.changeText(screen.getByTestId('garden-chat-input'), text);
  await act(async () => {
    fireEvent.press(screen.getByTestId('garden-chat-send'));
  });
}

describe('GardenChatScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    clearGardenChats();
    currentField.mockReturnValue({ id: 8, name: 'Hort Nord' });
  });

  it('greets with the garden name and suggests questions', () => {
    render(<GardenChatScreen />);

    expect(screen.getByText('Hort Nord')).toBeTruthy();
    expect(
      screen.getByText('gardenChat.intro:{"name":"Hort Nord"}'),
    ).toBeTruthy();
    expect(screen.getByTestId('garden-chat-waterNeed')).toBeTruthy();
    // No answer yet, so nothing to play on the 3D.
    expect(screen.queryByTestId('chat-twin')).toBeNull();
  });

  it('asks a suggestion and plays the answer on the 3D twin', async () => {
    ask.mockResolvedValue(answerOf(5, '2026-06-01', 'Senza acqua soffre.'));
    render(<GardenChatScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('garden-chat-noIrrigation'));
    });

    expect(ask).toHaveBeenCalledWith(
      8,
      'gardenChat.suggestion.noIrrigation',
      'it',
    );
    expect(screen.getByText('Senza acqua soffre.')).toBeTruthy();
    expect(
      screen.getByText('gardenChat.simulatedDays:{"days":5}'),
    ).toBeTruthy();
    expect(screen.getByText('gardenChat.simulatedSoil')).toBeTruthy();
    expect(screen.getByText('Weather data by Open-Meteo.com')).toBeTruthy();
    expect(screen.getByTestId('chat-twin').props.children).toBe(
      '8:5:2026-06-01',
    );
    // The chat owns the single 3D view while it is open.
    expect(screen.getByTestId('chat-twin').props.accessibilityHint).toBe(
      'chat',
    );
    expect(screen.getByText('gardenChat.shownOn3D')).toBeTruthy();
    expect(screen.queryByTestId('garden-chat-waterNeed')).toBeNull();
    // Under the 3D: the state of every zone on the shown day.
    expect(screen.getByTestId('scenario-day-panel')).toBeTruthy();
    expect(screen.getByText(/^gardenChat\.day\.title:\{"day":1,/)).toBeTruthy();
    fireEvent.press(screen.getByTestId('chat-twin'));
    expect(screen.getByText(/^gardenChat\.day\.title:\{"day":2,/)).toBeTruthy();
  });

  it('puts the newest answer on the 3D and goes back to an older one', async () => {
    ask
      .mockResolvedValueOnce(answerOf(3, '2026-06-01', 'First answer'))
      .mockResolvedValueOnce(answerOf(7, '2026-07-01', 'Second answer'));
    render(<GardenChatScreen />);

    await sendQuestion('Quanta acqua serve?');
    await sendQuestion('E senza annaffiare?');
    expect(screen.getByTestId('chat-twin').props.children).toBe(
      '8:7:2026-07-01',
    );

    const buttons = screen.getAllByTestId('garden-chat-show-3d');
    expect(buttons[0].props.accessibilityState.selected).toBe(false);
    fireEvent.press(buttons[0]);
    expect(screen.getByTestId('chat-twin').props.children).toBe(
      '8:3:2026-06-01',
    );
  });

  it('answers an advice question with a product of the market', async () => {
    ask.mockResolvedValue({
      ...answerOf(
        0,
        '',
        'I pomodori sono in fioritura: usa un concime al potassio.',
      ),
      intent: 'garden_advice',
      advice: {
        topic: 'fertilizer',
        products: [
          { id: 'p-1', name: 'Adob orgànic', price: 12.5, image_url: null },
        ],
        suggested_product_id: 'p-1',
      },
    });
    render(<GardenChatScreen />);

    await act(async () => {
      fireEvent.press(screen.getByTestId('garden-chat-fertilizer'));
    });

    expect(ask).toHaveBeenCalledWith(
      8,
      'gardenChat.suggestion.fertilizer',
      'it',
    );
    expect(
      screen.getByText(
        'I pomodori sono in fioritura: usa un concime al potassio.',
      ),
    ).toBeTruthy();
    expect(screen.getByTestId('advice-product-p-1')).toBeTruthy();
    // An advice is not simulated: nothing to play on the 3D.
    expect(screen.queryByTestId('chat-twin')).toBeNull();
    expect(screen.queryByTestId('garden-chat-show-3d')).toBeNull();
  });

  it('answers without the 3D when nothing could be simulated', async () => {
    ask.mockResolvedValue(answerOf(0, '', 'Aggiungi una coltura.'));
    render(<GardenChatScreen />);

    await sendQuestion('Quanta acqua serve?');

    expect(screen.getByText('Aggiungi una coltura.')).toBeTruthy();
    expect(screen.queryByTestId('garden-chat-show-3d')).toBeNull();
    expect(screen.queryByTestId('chat-twin')).toBeNull();
  });

  it('explains a failed question', async () => {
    ask.mockRejectedValue(new WaterQuestionError('expired', 401));
    render(<GardenChatScreen />);

    await sendQuestion('Quanta acqua serve?');

    expect(screen.getByTestId('garden-chat-error')).toBeTruthy();
    expect(screen.getByText('gardenChat.errors.session')).toBeTruthy();
  });

  it('shows the garden thinking and does not send twice', async () => {
    let resolve: (value: WaterAnswer) => void = () => undefined;
    ask.mockReturnValue(new Promise((done) => (resolve = done)));
    render(<GardenChatScreen />);

    await sendQuestion('Quanta acqua serve?');
    expect(screen.getByTestId('garden-chat-thinking')).toBeTruthy();
    expect(screen.getByTestId('garden-chat-input').props.value).toBe('');
    fireEvent.changeText(screen.getByTestId('garden-chat-input'), 'Altra?');
    expect(
      screen.getByTestId('garden-chat-send').props.accessibilityState.disabled,
    ).toBe(true);

    await act(async () => resolve(answerOf(2, '2026-06-01', 'Fatto')));
    await waitFor(() =>
      expect(screen.queryByTestId('garden-chat-thinking')).toBeNull(),
    );
  });

  it('keeps the send button off for a too short question', () => {
    render(<GardenChatScreen />);

    fireEvent.changeText(screen.getByTestId('garden-chat-input'), ' ab ');
    fireEvent.press(screen.getByTestId('garden-chat-send'));
    fireEvent(screen.getByTestId('garden-chat-input'), 'submitEditing');

    expect(ask).not.toHaveBeenCalled();
  });

  it('keeps the conversation when the chat is opened again', async () => {
    ask.mockResolvedValue(answerOf(2, '2026-06-01', 'Ricordami'));
    const { unmount } = render(<GardenChatScreen />);
    await sendQuestion('Quanta acqua serve?');
    unmount();

    render(<GardenChatScreen />);
    expect(screen.getByText('Ricordami')).toBeTruthy();
    expect(screen.getByText('Quanta acqua serve?')).toBeTruthy();
  });

  it('waits for the current garden before saying there is none', () => {
    currentField.mockReturnValue(undefined);
    render(<GardenChatScreen />);

    expect(screen.getByTestId('garden-chat-loading')).toBeTruthy();
    expect(screen.queryByTestId('garden-chat-no-garden')).toBeNull();
    expect(screen.queryByTestId('garden-chat-input')).toBeNull();
  });

  it('lifts the question bar above the keyboard on every system', () => {
    const remove = jest.fn();
    const addListener = jest
      .spyOn(Keyboard, 'addListener')
      .mockReturnValue({ remove } as unknown as ReturnType<
        typeof Keyboard.addListener
      >);
    const { unmount } = render(<GardenChatScreen />);

    expect(screen.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe(
      'padding',
    );
    expect(addListener).toHaveBeenCalledWith(
      'keyboardDidShow',
      expect.any(Function),
    );
    // The newest message is scrolled into sight when the keyboard opens.
    const onShow = addListener.mock.calls.find(
      ([event]) => event === 'keyboardDidShow',
    )?.[1] as () => void;
    expect(() => onShow()).not.toThrow();
    unmount();
    expect(remove).toHaveBeenCalled();
    addListener.mockRestore();
  });

  it('asks to choose a garden first', () => {
    currentField.mockReturnValue(null);
    render(<GardenChatScreen />);

    expect(screen.getByTestId('garden-chat-no-garden')).toBeTruthy();
    expect(screen.queryByTestId('garden-chat-input')).toBeNull();
  });

  it('goes back, or home when there is no screen behind', () => {
    (router.canGoBack as jest.Mock).mockReturnValueOnce(true);
    render(<GardenChatScreen />);
    fireEvent.press(screen.getByTestId('garden-chat-back'));
    expect(router.back).toHaveBeenCalledTimes(1);

    (router.canGoBack as jest.Mock).mockReturnValueOnce(false);
    fireEvent.press(screen.getByTestId('garden-chat-back'));
    expect(router.replace).toHaveBeenCalledWith('/app/home');
  });
});
