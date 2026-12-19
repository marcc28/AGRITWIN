import type { WaterAnswer } from '@/services/api_waterQuestion';
import {
  MAX_CHAT_MESSAGES,
  addGardenChatMessage,
  chatErrorOf,
  clearGardenChats,
  getGardenChat,
  newChatMessageId,
  subscribeGardenChat,
} from '@/services/gardenChat';

// Conversation of the garden chat (#393), kept in memory for each garden.

describe('garden chat conversation', () => {
  beforeEach(() => clearGardenChats());

  it('keeps the messages of each garden apart, oldest first', () => {
    addGardenChatMessage(1, { id: 'a', role: 'user', text: 'first' });
    addGardenChatMessage(2, { id: 'b', role: 'user', text: 'other garden' });
    addGardenChatMessage(1, { id: 'c', role: 'error', error: 'generic' });

    expect(getGardenChat(1).map((message) => message.id)).toEqual(['a', 'c']);
    expect(getGardenChat(2).map((message) => message.id)).toEqual(['b']);
    expect(getGardenChat(3)).toEqual([]);
  });

  it('returns the same list until something changes', () => {
    addGardenChatMessage(1, { id: 'a', role: 'user', text: 'first' });
    const before = getGardenChat(1);

    expect(getGardenChat(1)).toBe(before);
    expect(getGardenChat(5)).toBe(getGardenChat(6));
  });

  it('keeps only the latest messages', () => {
    for (let index = 0; index < MAX_CHAT_MESSAGES + 5; index++) {
      addGardenChatMessage(1, {
        id: `m${index}`,
        role: 'user',
        text: 'question',
      });
    }

    const messages = getGardenChat(1);
    expect(messages).toHaveLength(MAX_CHAT_MESSAGES);
    expect(messages[0].id).toBe('m5');
  });

  it('tells the listeners and forgets everything on logout', () => {
    const listener = jest.fn();
    const unsubscribe = subscribeGardenChat(listener);

    addGardenChatMessage(1, {
      id: 'a',
      role: 'garden',
      answer: { explanation: 'ok' } as WaterAnswer,
    });
    clearGardenChats();
    expect(listener).toHaveBeenCalledTimes(2);
    expect(getGardenChat(1)).toEqual([]);

    unsubscribe();
    addGardenChatMessage(1, { id: 'b', role: 'user', text: 'again' });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('gives every message its own id', () => {
    expect(newChatMessageId()).not.toBe(newChatMessageId());
  });

  it('says what went wrong from the HTTP status', () => {
    expect(chatErrorOf(401)).toBe('session');
    expect(chatErrorOf(404, 'Field not found')).toBe('notFound');
    // The server has no garden chat: its own 404 has another detail.
    expect(chatErrorOf(404, 'Not Found')).toBe('unavailable');
    expect(chatErrorOf(404)).toBe('unavailable');
    expect(chatErrorOf(502)).toBe('weather');
    expect(chatErrorOf(503)).toBe('weather');
    expect(chatErrorOf(500)).toBe('generic');
    expect(chatErrorOf(null)).toBe('generic');
  });
});
