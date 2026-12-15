import { StyleSheet } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },

  scrollContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },

  content: {
    width: '100%',
    maxWidth: 420,
  },

  date: {
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.light.textMuted,
  },

  title: {
    marginTop: 8,
    fontFamily: Fonts.serif,
    fontSize: 32,
    lineHeight: 38,
    color: Colors.light.primaryDark,
  },

  subtitle: {
    marginTop: 8,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },

  workingOn: {
    marginTop: 12,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },

  workingOnName: {
    fontWeight: '700',
    color: Colors.light.primaryDark,
  },

  dashboardActions: {
    gap: 10,
    marginTop: 12,
  },

  dashboardAction: {
    width: '100%',
    minHeight: 66,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    backgroundColor: Colors.light.surface,
    shadowColor: Colors.light.shadow,
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  dashboardActionPressed: {
    opacity: 0.75,
  },

  dashboardActionDisabled: {
    opacity: 0.5,
  },

  dashboardActionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.primaryDark,
  },

  dashboardActionCopy: {
    flex: 1,
    minWidth: 0,
  },

  dashboardActionHint: {
    marginTop: 3,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
});
