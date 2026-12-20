import { useCallback, useState, useSyncExternalStore } from 'react';

import {
  askWaterQuestion,
  WaterQuestionError,
} from '@/services/api_waterQuestion';
import {
  addGardenChatMessage,
  chatErrorOf,
  getGardenChat,
  newChatMessageId,
  subscribeGardenChat,
} from '@/services/gardenChat';

/** Shortest and longest question the backend accepts. */
export const MIN_QUESTION_LENGTH = 3;
export const MAX_QUESTION_LENGTH = 500;

/**
 * The garden chat of one garden: its messages and a way to ask a new
 * question. Only one question is asked at a time.
 */
export function useGardenChat(fieldId: number | null, language: string) {
  const messages = useSyncExternalStore(subscribeGardenChat, () =>
    fieldId === null ? getGardenChat(-1) : getGardenChat(fieldId),
  );
  const [asking, setAsking] = useState(false);

  const ask = useCallback(
    async (question: string) => {
      const text = question.trim().slice(0, MAX_QUESTION_LENGTH);
      if (fieldId === null || text.length < MIN_QUESTION_LENGTH || asking)
        return;

      addGardenChatMessage(fieldId, {
        id: newChatMessageId(),
        role: 'user',
        text,
      });
      setAsking(true);
      try {
        const answer = await askWaterQuestion(fieldId, text, language);
        addGardenChatMessage(fieldId, {
          id: newChatMessageId(),
          role: 'garden',
          answer,
        });
      } catch (error) {
        addGardenChatMessage(fieldId, {
          id: newChatMessageId(),
          role: 'error',
          error:
            error instanceof WaterQuestionError
              ? chatErrorOf(error.status, error.message)
              : chatErrorOf(null),
        });
      } finally {
        setAsking(false);
      }
    },
    [fieldId, language, asking],
  );

  return { messages, asking, ask };
}
