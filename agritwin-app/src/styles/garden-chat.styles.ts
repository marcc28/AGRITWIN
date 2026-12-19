import { Platform, StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

/** Size of the round floating chat button. */
export const CHAT_BUTTON_SIZE = 58;

const BUBBLE_RADIUS = 18;

export const styles = StyleSheet.create({
  /* ---------- Floating button ---------- */
  floatingButton: {
    position: 'absolute',
    right: 18,
    width: CHAT_BUTTON_SIZE,
    height: CHAT_BUTTON_SIZE,
    borderRadius: CHAT_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
    zIndex: 50,
  },

  floatingButtonPressed: {
    backgroundColor: Colors.light.primaryDark,
    transform: [{ scale: 0.96 }],
  },

  /* ---------- Screen ---------- */
  screen: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
    backgroundColor: Colors.light.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },

  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.surfaceSecondary,
  },

  headerText: {
    flex: 1,
  },

  title: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.text,
  },

  subtitle: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  scroll: {
    flex: 1,
    width: '100%',
    ...(Platform.OS === 'web' ? { overflow: 'scroll' as const } : {}),
  },

  scrollContent: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 18,
    gap: 10,
  },

  /* ---------- Bubbles ---------- */
  row: {
    flexDirection: 'row',
  },

  rowUser: {
    justifyContent: 'flex-end',
  },

  bubble: {
    maxWidth: '86%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BUBBLE_RADIUS,
  },

  bubbleGarden: {
    backgroundColor: Colors.light.surface,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  bubbleUser: {
    backgroundColor: Colors.light.surfaceSecondary,
    borderTopRightRadius: 4,
  },

  bubbleError: {
    backgroundColor: Colors.light.dangerBackground,
    borderTopLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.light.dangerBorder,
  },

  bubbleText: {
    fontSize: 15,
    lineHeight: 21,
    color: Colors.light.text,
  },

  errorText: {
    fontSize: 14,
    lineHeight: 20,
    color: Colors.light.dangerText,
  },

  note: {
    marginTop: 6,
    fontSize: 12,
    lineHeight: 16,
    color: Colors.light.textSecondary,
  },

  attribution: {
    marginTop: 4,
    fontSize: 10,
    color: Colors.light.textMuted,
  },

  show3DButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: Colors.light.primary,
  },

  show3DButtonActive: {
    backgroundColor: Colors.light.successBackground,
    borderWidth: 1,
    borderColor: Colors.light.successBorder,
  },

  show3DText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.surface,
  },

  show3DTextActive: {
    color: Colors.light.successText,
  },

  thinkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  /* ---------- Suggestions ---------- */
  suggestionsTitle: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },

  suggestion: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.primary,
    backgroundColor: Colors.light.surface,
  },

  suggestionText: {
    fontSize: 14,
    color: Colors.light.primaryDark,
  },

  /* ---------- Input ---------- */
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 8,
    backgroundColor: Colors.light.surface,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },

  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 120,
    paddingHorizontal: 14,
    paddingTop: 11,
    paddingBottom: 11,
    borderRadius: 21,
    fontSize: 15,
    color: Colors.light.text,
    backgroundColor: Colors.light.background,
  },

  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },

  sendButtonDisabled: {
    backgroundColor: Colors.light.border,
  },

  loading: {
    marginTop: 32,
  },

  emptyText: {
    margin: 24,
    fontSize: 15,
    textAlign: 'center',
    color: Colors.light.textSecondary,
  },
});

/** Colours of the thirst of a zone in the day panel. */
export const THIRST_LOOK = {
  fine: {
    background: Colors.light.successBackground,
    border: Colors.light.successBorder,
    text: Colors.light.successText,
    bar: '#4E8A5E',
  },
  thirsty: {
    background: '#FBEFD8',
    border: '#E5C68D',
    text: '#7F5716',
    bar: '#D39B3A',
  },
  veryThirsty: {
    background: Colors.light.dangerBackground,
    border: Colors.light.dangerBorder,
    text: Colors.light.dangerText,
    bar: '#B9543F',
  },
} as const;

export const dayStyles = StyleSheet.create({
  panel: {
    padding: 14,
    gap: 10,
    borderRadius: 18,
    backgroundColor: Colors.light.surface,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  title: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },

  zone: {
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },

  zoneHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },

  zoneName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.text,
  },

  badge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
  },

  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },

  moistureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  label: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  bar: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: Colors.light.background,
  },

  barFill: {
    height: '100%',
    borderRadius: 4,
  },

  value: {
    minWidth: 38,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },

  detail: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
});

/** Market products suggested with a garden advice. */
export const adviceStyles = StyleSheet.create({
  products: {
    marginTop: 10,
    gap: 8,
  },

  productsTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },

  product: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.background,
  },

  productPressed: {
    opacity: 0.75,
  },

  productImage: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: Colors.light.surfaceSecondary,
  },

  productNoImage: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  productText: {
    flex: 1,
    gap: 2,
  },

  productName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.text,
  },

  productPrice: {
    fontSize: 13,
    color: Colors.light.primaryDark,
  },
});
