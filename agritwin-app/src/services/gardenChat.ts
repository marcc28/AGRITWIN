// services/gardenChat.ts
// Conversation of the garden chat (#393), kept in memory for each garden while
// the app is open. The floating chat button can be pressed from any screen, so
// the chat finds the questions already asked when it is opened again.

import type { WaterAnswer } from './api_waterQuestion';

export type GardenChatError =
  'session' | 'notFound' | 'unavailable' | 'weather' | 'generic';

/** What the backend says when the garden is not one of the user's. */
const GARDEN_NOT_FOUND = 'Field not found';

export type GardenChatMessage =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'garden'; answer: WaterAnswer }
  | { id: string; role: 'error'; error: GardenChatError };

/** The longest conversation kept for one garden; older messages are dropped. */
export const MAX_CHAT_MESSAGES = 40;

const conversations = new Map<number, GardenChatMessage[]>();
const listeners = new Set<() => void>();
let nextId = 0;

const EMPTY: GardenChatMessage[] = [];

export function newChatMessageId(): string {
  nextId += 1;
  return `chat-${nextId}`;
}

/** Messages of the garden, oldest first. */
export function getGardenChat(fieldId: number): GardenChatMessage[] {
  return conversations.get(fieldId) ?? EMPTY;
}

export function addGardenChatMessage(
  fieldId: number,
  message: GardenChatMessage,
): void {
  const messages = [...getGardenChat(fieldId), message];
  conversations.set(fieldId, messages.slice(-MAX_CHAT_MESSAGES));
  listeners.forEach((listener) => listener());
}

/** Empties every conversation, for example when the user logs out. */
export function clearGardenChats(): void {
  conversations.clear();
  listeners.forEach((listener) => listener());
}

export function subscribeGardenChat(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * What the chat says for a failed question, from the HTTP status and the
 * detail of the backend. A 404 without the garden detail means the server
 * has no garden chat yet (for example an older deploy).
 */
export function chatErrorOf(
  status: number | null | undefined,
  detail?: string | null,
): GardenChatError {
  if (status === 401) return 'session';
  if (status === 404) {
    return detail === GARDEN_NOT_FOUND ? 'notFound' : 'unavailable';
  }
  if (status === 502 || status === 503) return 'weather';
  return 'generic';
}
