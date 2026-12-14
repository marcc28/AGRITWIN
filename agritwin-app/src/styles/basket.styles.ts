import { StyleSheet } from 'react-native';
import type { Colors } from '@/constants/theme';

type BasketColorKey =
  | 'primary'
  | 'primaryDark'
  | 'background'
  | 'surface'
  | 'surfaceSecondary'
  | 'text'
  | 'textSecondary'
  | 'textMuted'
  | 'border'
  | 'dangerBackground'
  | 'dangerText'
  | 'shadow';

type ThemeColors = Record<BasketColorKey, string>;

export function getBasketStyles(
  palette: ThemeColors,
  {
    width,
    height,
    bottomInset,
  }: { width: number; height: number; bottomInset: number },
) {
  const compact = width < 360;
  const compactLandscape = width > height && height < 600;
  const columns = width >= 1600 ? 3 : width >= 680 ? 2 : 1;
  const maxContentWidth =
    width >= 1600 ? 1320 : width >= 1024 ? 1200 : width >= 680 ? 960 : 560;
  const horizontalInset = compact ? 12 : width >= 600 ? 24 : 16;
  const contentWidth = Math.min(width, maxContentWidth);
  const gap = width >= 600 ? 16 : 12;
  const cardWidth =
    (contentWidth - horizontalInset * 2 - gap * (columns - 1)) / columns;
  const thumbSize = compactLandscape ? 52 : compact ? 56 : 68;

  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: palette.background,
    },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.background,
      gap: 12,
    },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      alignSelf: 'flex-start',
      marginHorizontal: horizontalInset,
      marginTop: 45,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      backgroundColor: palette.surfaceSecondary,
      gap: 6,
    },
    quantityInput: {
      color: palette.text,
      fontSize: 14,
      fontWeight: '800',
      minWidth: compact ? 55 : 65,
      maxWidth: 85,
      textAlign: 'center',
      backgroundColor: palette.surfaceSecondary,
      borderRadius: 8,
      paddingVertical: 6,
      paddingHorizontal: 8,
      borderWidth: 1,
      borderColor: palette.border,
    },
    backButtonPressed: {
      opacity: 0.65,
    },
    backArrow: {
      color: palette.primaryDark,
      fontSize: 28,
      lineHeight: 30,
      fontWeight: '600',
    },
    backButtonText: {
      color: palette.primaryDark,
      fontSize: 14,
      fontWeight: '700',
    },
    header: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: maxContentWidth,
      paddingHorizontal: horizontalInset,
      paddingTop: compactLandscape ? 6 : 14,
      paddingBottom: compactLandscape ? 8 : 14,
    },
    eyebrow: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 1.5,
    },
    title: {
      color: palette.text,
      fontSize: compactLandscape ? 24 : 29,
      fontWeight: '800',
      marginTop: 5,
    },
    subtitle: {
      color: palette.textSecondary,
      fontSize: 14,
      marginTop: 4,
    },
    content: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: maxContentWidth,
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'flex-start',
      justifyContent: columns === 1 ? 'center' : 'flex-start',
      paddingHorizontal: horizontalInset,
      paddingTop: compactLandscape ? 4 : 8,
      paddingBottom: compactLandscape ? 8 : 18,
      gap,
    },
    itemCard: {
      width: cardWidth,
      backgroundColor: palette.surface,
      borderRadius: compactLandscape ? 15 : 18,
      padding: compactLandscape ? 11 : compact ? 12 : 15,
      borderWidth: 1,
      borderColor: palette.border,
    },
    itemTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: compact ? 8 : 12,
    },
    productImage: {
      width: thumbSize,
      height: thumbSize,
      borderRadius: 13,
      backgroundColor: palette.surfaceSecondary,
    },
    imagePlaceholder: {
      width: thumbSize,
      height: thumbSize,
      borderRadius: 13,
      backgroundColor: palette.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeholderIcon: {
      fontSize: 28,
    },
    productInfo: {
      flex: 1,
      minWidth: 0,
      gap: 4,
    },
    productName: {
      color: palette.text,
      fontSize: compactLandscape ? 14 : 16,
      fontWeight: '800',
    },
    unitPrice: {
      color: palette.textMuted,
      fontSize: 12,
    },
    unitPriceOld: {
      textDecorationLine: 'line-through',
    },
    subtotal: {
      color: palette.primary,
      fontSize: 15,
      fontWeight: '800',
    },
    removeButton: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: palette.dangerBackground,
      alignItems: 'center',
      justifyContent: 'center',
    },
    removeText: {
      color: palette.dangerText,
      fontSize: 23,
      lineHeight: 26,
    },
    itemBottom: {
      borderTopWidth: 1,
      borderTopColor: palette.border,
      marginTop: 12,
      paddingTop: 10,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    quantityLabel: {
      color: palette.textSecondary,
      fontSize: 12,
      flex: 1,
    },
    quantityControls: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: compact ? 7 : 12,
    },
    quantityButton: {
      width: 30,
      height: 30,
      borderRadius: 10,
      backgroundColor: palette.surfaceSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quantityButtonText: {
      color: palette.primaryDark,
      fontSize: 20,
      fontWeight: '700',
    },
    quantityValue: {
      color: palette.text,
      fontSize: 14,
      fontWeight: '800',
      minWidth: 42,
      textAlign: 'center',
    },
    empty: {
      width: '100%',
      alignItems: 'center',
      paddingVertical: compactLandscape ? 26 : 55,
      gap: 10,
    },
    emptyIcon: {
      fontSize: 44,
    },
    emptyTitle: {
      color: palette.text,
      fontSize: 19,
      fontWeight: '800',
    },
    muted: {
      color: palette.textMuted,
      fontSize: 14,
    },
    errorBox: {
      alignSelf: 'center',
      width: '100%',
      maxWidth: maxContentWidth,
      marginBottom: 8,
      paddingHorizontal: horizontalInset,
    },
    errorCard: {
      padding: 13,
      borderRadius: 12,
      backgroundColor: palette.dangerBackground,
    },
    errorText: {
      color: palette.dangerText,
      fontSize: 13,
    },
    retry: {
      color: palette.dangerText,
      fontWeight: '800',
      marginTop: 8,
    },
    footer: {
      width: '100%',
      alignItems: 'center',
      paddingTop: compactLandscape ? 8 : 12,
      paddingBottom: Math.max(bottomInset, 10),
      backgroundColor: palette.surface,
      borderTopWidth: 1,
      borderTopColor: palette.border,
      shadowColor: palette.shadow,
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
      elevation: 8,
    },
    footerContent: {
      width: '100%',
      maxWidth: maxContentWidth,
      paddingHorizontal: horizontalInset,
    },
    footerSummary: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: compactLandscape ? 6 : 10,
    },
    footerLabel: {
      color: palette.textSecondary,
      fontSize: 13,
      fontWeight: '600',
    },
    footerTotal: {
      color: palette.primary,
      fontSize: compactLandscape ? 19 : 22,
      fontWeight: '900',
    },
    buyButton: {
      minHeight: compactLandscape ? 42 : 50,
      backgroundColor: palette.primary,
      borderRadius: 14,
      paddingVertical: compactLandscape ? 10 : 14,
      paddingHorizontal: 16,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buyButtonPressed: {
      opacity: 0.8,
    },
    buyButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: '800',
    },
    disabled: {
      opacity: 0.5,
    },
  });
}
