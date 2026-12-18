import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AdviceProducts from '@/components/garden-chat/AdviceProducts';
import ScenarioDayPanel from '@/components/garden-chat/ScenarioDayPanel';
import { Colors } from '@/constants/theme';
import { DigitalTwinCard } from '@/digital-twin/DigitalTwinCard';
import type { TwinField } from '@/digital-twin/twinGeometry';
import { useCurrentField } from '@/hooks/use-current-field';
import {
  MAX_QUESTION_LENGTH,
  MIN_QUESTION_LENGTH,
  useGardenChat,
} from '@/hooks/use-garden-chat';
import type { WaterAnswer } from '@/services/api_waterQuestion';
import type { GardenChatMessage } from '@/services/gardenChat';
import { styles } from '@/styles/garden-chat.styles';
import { scenarioTwinDays, simulatedDayCount } from '@/utils/whatIfTwin';

const SUGGESTIONS = [
  'gardenChat.suggestion.waterNeed',
  'gardenChat.suggestion.noIrrigation',
  'gardenChat.suggestion.progress',
  'gardenChat.suggestion.fertilizer',
] as const;

type AnswerMessage = Extract<GardenChatMessage, { role: 'garden' }>;

function playsOn3D(message: GardenChatMessage): message is AnswerMessage {
  return (
    message.role === 'garden' &&
    simulatedDayCount(message.answer.simulation) > 0
  );
}

function AnswerBubble({
  answer,
  shown,
  onShow,
}: {
  answer: WaterAnswer;
  shown: boolean | null;
  onShow: () => void;
}) {
  const { t } = useTranslation();
  const simulation = answer.simulation;
  const days = simulatedDayCount(simulation);

  return (
    <View style={styles.row}>
      <View style={[styles.bubble, styles.bubbleGarden]}>
        <Text style={styles.bubbleText}>{answer.explanation}</Text>
        {days > 0 && (
          <Text style={styles.note}>
            {t('gardenChat.simulatedDays', { days })}
          </Text>
        )}
        {simulation?.simulated_data && (
          <Text style={styles.note}>{t('gardenChat.simulatedSoil')}</Text>
        )}
        {answer.advice && <AdviceProducts advice={answer.advice} />}
        {simulation?.forecast_attribution && (
          <Text style={styles.attribution}>
            {simulation.forecast_attribution}
          </Text>
        )}
        {shown !== null && (
          <Pressable
            testID="garden-chat-show-3d"
            accessibilityRole="button"
            accessibilityState={{ selected: shown }}
            onPress={onShow}
            style={[styles.show3DButton, shown && styles.show3DButtonActive]}
          >
            <Ionicons
              name="cube-outline"
              size={16}
              color={shown ? Colors.light.successText : Colors.light.surface}
            />
            <Text style={[styles.show3DText, shown && styles.show3DTextActive]}>
              {t(shown ? 'gardenChat.shownOn3D' : 'gardenChat.showOn3D')}
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/**
 * Garden chat (#393): the user asks what happens to the water of the garden
 * and the answer is played day by day on the 3D twin. Opened from the
 * floating chat button of any screen.
 */
export default function GardenChatScreen() {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const field = useCurrentField();
  const fieldId = field ? Number(field.id) : null;
  const { messages, asking, ask } = useGardenChat(
    fieldId,
    i18n?.resolvedLanguage ?? i18n?.language ?? 'en',
  );
  const [question, setQuestion] = useState('');
  const [shownId, setShownId] = useState<string | null>(null);
  const [shownDay, setShownDay] = useState(0);
  const scrollRef = useRef<ScrollView>(null);

  // The 3D plays the answer the user picked, or else the latest one.
  const playable = useMemo(() => messages.filter(playsOn3D), [messages]);
  const shown =
    playable.find((message) => message.id === shownId) ?? playable.at(-1);
  const latestPlayableId = playable.at(-1)?.id;

  useEffect(() => {
    // A new answer goes on the 3D at once.
    setShownId(null);
  }, [latestPlayableId]);

  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: true });
  }, [messages.length, asking]);

  useEffect(() => {
    // The newest message stays in sight above the keyboard.
    const subscription = Keyboard.addListener('keyboardDidShow', () =>
      scrollRef.current?.scrollToEnd({ animated: true }),
    );
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    // Another answer on the 3D starts from its first day.
    setShownDay(0);
  }, [shown?.id]);

  const scenarioDays = useCallback(
    (twin: TwinField) => scenarioTwinDays(twin, shown?.answer.simulation),
    [shown],
  );

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/app/home');
  };

  const send = (text: string) => {
    if (text.trim().length < MIN_QUESTION_LENGTH || asking) return;
    setQuestion('');
    void ask(text);
  };

  const showOn3D = (id: string) => {
    setShownId(id);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  const canSend = question.trim().length >= MIN_QUESTION_LENGTH && !asking;

  return (
    <KeyboardAvoidingView
      testID="garden-chat-screen"
      style={styles.screen}
      // Android draws edge to edge, so the window no longer shrinks for the
      // keyboard: the screen lifts the question bar itself on both systems.
      behavior="padding"
    >
      <View style={[styles.header, { paddingTop: 14 + insets.top }]}>
        <Pressable
          testID="garden-chat-back"
          accessibilityRole="button"
          accessibilityLabel={t('gardenChat.back')}
          onPress={goBack}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={22} color={Colors.light.text} />
        </Pressable>
        <View style={styles.avatar}>
          <Ionicons name="leaf" size={20} color={Colors.light.primaryDark} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>{t('gardenChat.title')}</Text>
          {field && (
            <Text style={styles.subtitle} numberOfLines={1}>
              {field.name}
            </Text>
          )}
        </View>
      </View>

      {field === undefined ? (
        // The current garden is still being read.
        <ActivityIndicator
          testID="garden-chat-loading"
          style={styles.loading}
          color={Colors.light.primary}
        />
      ) : fieldId === null ? (
        <Text testID="garden-chat-no-garden" style={styles.emptyText}>
          {t('gardenChat.noGarden')}
        </Text>
      ) : (
        <>
          <ScrollView
            ref={scrollRef}
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {shown && (
              <>
                <DigitalTwinCard
                  fieldId={fieldId}
                  variant="forecast"
                  place="chat"
                  scenarioDays={scenarioDays}
                  onDayChange={setShownDay}
                />
                <ScenarioDayPanel
                  simulation={shown.answer.simulation}
                  offset={shownDay}
                />
              </>
            )}

            <View style={styles.row}>
              <View style={[styles.bubble, styles.bubbleGarden]}>
                <Text style={styles.bubbleText}>
                  {t('gardenChat.intro', { name: field?.name ?? '' })}
                </Text>
              </View>
            </View>

            {messages.length === 0 && (
              <>
                <Text style={styles.suggestionsTitle}>
                  {t('gardenChat.suggestionsTitle')}
                </Text>
                {SUGGESTIONS.map((key) => (
                  <Pressable
                    key={key}
                    testID={`garden-chat-${key.split('.').at(-1)}`}
                    accessibilityRole="button"
                    onPress={() => send(t(key))}
                    style={styles.suggestion}
                  >
                    <Text style={styles.suggestionText}>{t(key)}</Text>
                  </Pressable>
                ))}
              </>
            )}

            {messages.map((message) => {
              if (message.role === 'user') {
                return (
                  <View key={message.id} style={[styles.row, styles.rowUser]}>
                    <View style={[styles.bubble, styles.bubbleUser]}>
                      <Text style={styles.bubbleText}>{message.text}</Text>
                    </View>
                  </View>
                );
              }
              if (message.role === 'error') {
                return (
                  <View key={message.id} style={styles.row}>
                    <View
                      testID="garden-chat-error"
                      style={[styles.bubble, styles.bubbleError]}
                    >
                      <Text style={styles.errorText}>
                        {t(`gardenChat.errors.${message.error}`)}
                      </Text>
                    </View>
                  </View>
                );
              }
              return (
                <AnswerBubble
                  key={message.id}
                  answer={message.answer}
                  shown={playsOn3D(message) ? message.id === shown?.id : null}
                  onShow={() => showOn3D(message.id)}
                />
              );
            })}

            {asking && (
              <View style={styles.row}>
                <View
                  testID="garden-chat-thinking"
                  style={[
                    styles.bubble,
                    styles.bubbleGarden,
                    styles.thinkingRow,
                  ]}
                >
                  <ActivityIndicator color={Colors.light.primary} />
                  <Text style={styles.bubbleText}>
                    {t('gardenChat.thinking')}
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          <View style={[styles.inputBar, { paddingBottom: 8 + insets.bottom }]}>
            <TextInput
              testID="garden-chat-input"
              value={question}
              onChangeText={setQuestion}
              placeholder={t('gardenChat.placeholder')}
              placeholderTextColor={Colors.light.textMuted}
              maxLength={MAX_QUESTION_LENGTH}
              multiline
              style={styles.input}
              onSubmitEditing={() => send(question)}
              submitBehavior="submit"
              returnKeyType="send"
            />
            <Pressable
              testID="garden-chat-send"
              accessibilityRole="button"
              accessibilityLabel={t('gardenChat.send')}
              accessibilityState={{ disabled: !canSend }}
              disabled={!canSend}
              onPress={() => send(question)}
              style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
            >
              <Ionicons name="send" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
