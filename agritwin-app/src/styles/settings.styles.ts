import { Platform, StyleSheet } from 'react-native';

import { Colors } from '../constants/theme';

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },

  scroll: {
    flex: 1,
    width: '100%',
    ...(Platform.OS === 'web' ? { overflow: 'scroll' as const } : {}),
  },

  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 20,
    paddingBottom: 48,
  },

  container: {
    width: '100%',
    maxWidth: 360,
  },

  date: {
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.light.textMuted,
  },

  title: {
    marginTop: 4,
    marginBottom: 14,
    fontSize: 24,
    fontWeight: 'bold',
    color: Colors.light.primaryDark,
  },

  sections: {
    gap: 12,
  },

  profileCard: {
    backgroundColor: Colors.light.surface,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    shadowColor: Colors.light.shadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },

  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.light.primaryDark,
    marginBottom: 4,
  },

  editRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.light.background,
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  editText: {
    flex: 1,
    marginRight: 8,
  },

  editLabel: {
    fontSize: 11,
    color: Colors.light.textMuted,
    marginBottom: 2,
  },

  editValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.light.text,
    flexShrink: 1,
  },

  languageBlock: {
    marginTop: 8,
    backgroundColor: Colors.light.background,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  languageLabel: {
    fontSize: 11,
    color: Colors.light.textMuted,
    marginBottom: 8,
  },

  languageGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },

  chip: {
    width: '48.5%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 6,
    backgroundColor: Colors.light.surface,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  chipSelected: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },

  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
    textAlign: 'center',
  },

  chipTextSelected: {
    color: Colors.light.surface,
  },

  accountInput: {
    width: '100%',
    height: 44,
    borderRadius: 12,
    paddingHorizontal: 12,
    backgroundColor: Colors.light.surface,
    borderWidth: 1,
    borderColor: Colors.light.border,
    color: Colors.light.text,
    marginTop: 6,
  },

  accountButtons: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },

  accountButton: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },

  accountCancel: {
    backgroundColor: Colors.light.surface,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  accountAccept: {
    backgroundColor: Colors.light.primary,
  },

  accountCancelText: {
    fontWeight: '700',
    color: Colors.light.textSecondary,
  },

  accountAcceptText: {
    fontWeight: '700',
    color: Colors.light.surface,
  },

  errorText: {
    marginBottom: 10,
    fontSize: 13,
    color: Colors.light.dangerText,
  },

  logoutText: {
    color: Colors.light.dangerText,
    fontWeight: 'bold',
  },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 14,
    borderRadius: 20,
    backgroundColor: Colors.light.dangerBackground,
    borderWidth: 1,
    borderColor: Colors.light.dangerBorder,
  },

  logoutIcon: {
    width: 24,
    height: 24,
    marginRight: 10,
  },
});
