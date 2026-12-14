import { StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';

type ThemeColors = typeof Colors.light | typeof Colors.dark;

export function getProductStyles(
  palette: ThemeColors,
  width: number,
  height: number,
) {
  const compact = width < 360;
  const landscape = width > height && height < 600;

  const horizontalInset = compact ? 12 : width >= 600 ? 24 : 18;
  const maxWidth = width >= 1024 ? 850 : width >= 600 ? 700 : 560;

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: palette.background,
    },

    scrollContent: {
      flexGrow: 1,
      alignItems: 'center',
      paddingHorizontal: horizontalInset,
    },

    card: {
      width: '100%',
      maxWidth,
      backgroundColor: palette.surface,
      borderRadius: 22,
      padding: compact ? 17 : 24,
      borderWidth: 1,
      borderColor: palette.border,
      overflow: 'hidden',
      shadowColor: palette.shadow,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.1,
      shadowRadius: 18,
      elevation: 3,
    },

    decoration: {
      position: 'absolute',
      top: 0,
      right: 0,
    },

    decorCircleLarge: {
      position: 'absolute',
      width: 150,
      height: 150,
      borderRadius: 75,
      backgroundColor: palette.surfaceSecondary,
      opacity: 0.6,
      top: -90,
      right: -60,
    },

    decorCircleSmall: {
      position: 'absolute',
      width: 90,
      height: 90,
      borderRadius: 45,
      backgroundColor: palette.primary,
      opacity: 0.08,
      top: -35,
      right: 65,
    },

    decorCircleTiny: {
      position: 'absolute',
      width: 45,
      height: 45,
      borderRadius: 23,
      backgroundColor: palette.primary,
      opacity: 0.12,
      top: 65,
      right: -10,
    },

    topLine: {
      height: 4,
      width: 55,
      borderRadius: 4,
      backgroundColor: palette.primary,
      marginBottom: 20,
    },

    heroRow: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },

    heroIcon: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.successBackground,
      marginBottom: 20,
    },

    header: {
      marginTop: landscape ? 4 : 8,
    },

    eyebrow: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.5,
    },

    title: {
      color: palette.text,
      fontSize: compact ? 25 : 30,
      fontWeight: '800',
      marginTop: 7,
    },

    description: {
      color: palette.textSecondary,
      fontSize: 14,
      lineHeight: 21,
      marginTop: 7,
    },

    formContent: {
      marginTop: 28,
    },

    fieldContainer: {
      marginBottom: 17,
    },

    quantityTitle: {
      color: palette.text,
      fontSize: 14,
      fontWeight: '700',
      marginBottom: 8,
    },

    input: {
      width: '100%',
      minHeight: 52,
      backgroundColor: palette.surfaceSecondary,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 13,
      color: palette.text,
      fontSize: 15,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },

    multilineInput: {
      minHeight: 100,
      textAlignVertical: 'top',
    },

    inputError: {
      borderColor: palette.dangerText,
    },

    fieldError: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: 6,
    },

    fieldErrorText: {
      flex: 1,
      color: palette.dangerText,
      fontSize: 13,
    },

    quantityHint: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 4,
    },

    separator: {
      height: 1,
      backgroundColor: palette.border,
      marginVertical: 20,
    },

    imageSection: {
      marginBottom: 22,
    },

    imagePickerButton: {
      marginTop: 10,
      minHeight: 168,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: palette.primary,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.surfaceSecondary,
      paddingHorizontal: 20,
      paddingVertical: 18,
    },

    imageIconWrap: {
      width: 54,
      height: 54,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.successBackground,
      marginBottom: 12,
    },

    imagePickerText: {
      color: palette.text,
      fontSize: 15,
      fontWeight: '700',
      textAlign: 'center',
    },

    imagePickerHint: {
      color: palette.textMuted,
      fontSize: 12,
      lineHeight: 18,
      marginTop: 5,
      textAlign: 'center',
    },

    imagePreview: {
      width: '100%',
      height: 190,
      borderRadius: 14,
      marginTop: 10,
      backgroundColor: palette.surfaceSecondary,
    },

    imageRemoveButton: {
      marginTop: 10,
      padding: 12,
      borderRadius: 12,
      alignItems: 'center',
      backgroundColor: palette.dangerBackground,
    },

    imageRemoveText: {
      color: palette.dangerText,
      fontWeight: '600',
    },

    imageActions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 9,
      marginTop: 10,
    },

    imageActionButton: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 10,
      borderRadius: 12,
      backgroundColor: palette.primary,
    },

    imageActionText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '700',
    },

    imageActionDanger: {
      flex: 1,
      minHeight: 44,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingHorizontal: 10,
      borderRadius: 12,
      backgroundColor: palette.dangerBackground,
    },

    imageActionDangerText: {
      color: palette.dangerText,
      fontSize: 12,
      fontWeight: '700',
    },

    imageRestoreButton: {
      alignItems: 'center',
      paddingVertical: 11,
    },

    imageRestoreText: {
      color: palette.primary,
      fontSize: 13,
      fontWeight: '700',
    },

    visibilityContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 16,
      marginBottom: 22,
    },

    visibilityTextContainer: {
      flex: 1,
    },

    errorBox: {
      backgroundColor: palette.dangerBackground,
      borderColor: palette.dangerText,
      borderWidth: 1,
      borderRadius: 12,
      padding: 13,
      marginBottom: 18,
    },

    errorText: {
      color: palette.dangerText,
      fontSize: 13,
    },

    basketButton: {
      minHeight: 50,
      backgroundColor: palette.primary,
      borderRadius: 14,
      paddingVertical: 14,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },

    saveButtonContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },

    basketButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },

    backButton: {
      minHeight: 46,
      borderRadius: 14,
      backgroundColor: palette.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 12,
      marginTop: 12,
    },

    backButtonText: {
      color: palette.primaryDark,
      fontSize: 14,
      fontWeight: '700',
    },

    footerText: {
      color: palette.textMuted,
      fontSize: 11,
      textAlign: 'center',
      marginTop: 18,
    },
    imagePreviewContainer: {
      position: 'relative',
      width: '100%',
      overflow: 'hidden',
      borderRadius: 16,
    },

    imageHoverOverlay: {
      ...StyleSheet.absoluteFillObject,
      justifyContent: 'center',
      alignItems: 'center',
      gap: 8,
    },

    imageHoverText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '700',
    },
    deleteConfirmation: {
      width: '100%',
      marginBottom: 15,
      padding: 12,
      borderRadius: 8,
      backgroundColor: '#fff',
      borderWidth: 1,
      borderColor: '#dee2e6',
    },

    deleteActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 10,
      marginTop: 5,
    },
  });
}
