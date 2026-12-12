import { StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';

type Palette = (typeof Colors)[keyof typeof Colors];

export const createProductManagerStyles = (palette: Palette) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: palette.background,
    },
    center: {
      flex: 1,
      backgroundColor: palette.background,
      justifyContent: 'center',
      alignItems: 'center',
      padding: 28,
    },
    loadingText: {
      marginTop: 14,
      color: palette.textSecondary,
    },
    header: {
      marginTop: 14,
      marginBottom: 20,
      paddingHorizontal: 20,
      paddingTop: 22,
      paddingBottom: 22,
      borderRadius: 22,
      backgroundColor: palette.surfaceSecondary,
    },
    eyebrow: {
      color: palette.primary,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 1.5,
      marginBottom: 12,
    },
    welcomeTitle: {
      fontSize: 27,
      fontWeight: '800',
      color: palette.text,
    },
    welcomeDescription: {
      fontSize: 14,
      color: palette.textSecondary,
      marginTop: 7,
      lineHeight: 21,
    },
    createButton: {
      backgroundColor: palette.primary,
      borderRadius: 20,
      padding: 16,
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 26,
      shadowColor: palette.shadow,
      shadowOffset: { width: 0, height: 5 },
      shadowOpacity: 0.16,
      shadowRadius: 10,
      elevation: 3,
    },
    createIconWrap: {
      width: 42,
      height: 42,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.2)',
      marginRight: 13,
    },
    createIcon: {
      color: '#FFFFFF',
      fontSize: 24,
      marginRight: 12,
    },
    createTextContainer: {
      flex: 1,
    },
    createTitle: {
      color: '#FFFFFF',
      fontSize: 17,
      fontWeight: '800',
    },
    createSubtitle: {
      color: '#FFFFFF',
      fontSize: 12,
      marginTop: 4,
      opacity: 0.82,
    },
    createArrow: {
      color: '#FFFFFF',
      fontSize: 24,
    },
    sectionTitle: {
      color: palette.text,
      fontSize: 19,
      fontWeight: '800',
    },
    statsContainer: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 14,
      marginBottom: 30,
    },
    statCard: {
      flex: 1,
      backgroundColor: palette.surface,
      minHeight: 108,
      padding: 13,
      borderRadius: 17,
      borderWidth: 1,
      borderColor: palette.border,
    },
    statIconWrap: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.surfaceSecondary,
      marginBottom: 8,
    },
    statIconPublic: {
      backgroundColor: palette.successBackground,
    },
    statIconHidden: {
      backgroundColor: palette.dangerBackground,
    },
    statNumber: {
      fontSize: 23,
      fontWeight: '800',
      color: palette.text,
    },
    statNumberPublic: {
      color: palette.primary,
    },
    statNumberHidden: {
      color: palette.secondary,
    },
    statLabel: {
      color: palette.textMuted,
      fontSize: 12,
      marginTop: 5,
    },
    productsHeading: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 16,
    },
    productsSubtitle: {
      color: palette.textMuted,
      fontSize: 12,
      marginTop: 5,
    },
    productCount: {
      color: palette.primary,
      fontWeight: '800',
      fontSize: 16,
    },
    productCard: {
      backgroundColor: palette.surface,
      borderRadius: 19,
      padding: 11,
      marginBottom: 12,
      flexDirection: 'row',
      borderWidth: 1,
      borderColor: palette.border,
      shadowColor: palette.shadow,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.08,
      shadowRadius: 8,
      elevation: 2,
    },
    productImageContainer: {
      width: 92,
      height: 112,
      borderRadius: 14,
      overflow: 'hidden',
      backgroundColor: palette.surfaceSecondary,
    },
    productImage: {
      width: '100%',
      height: '100%',
    },
    imagePlaceholder: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
    },
    placeholderIcon: {
      fontSize: 32,
    },
    productInfo: {
      flex: 1,
      marginLeft: 12,
      justifyContent: 'center',
      minWidth: 0,
    },
    productTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    productName: {
      flex: 1,
      color: palette.text,
      fontSize: 15,
      fontWeight: '800',
    },
    statusBadge: {
      borderRadius: 20,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    publicBadge: {
      backgroundColor: palette.successBackground,
    },
    hiddenBadge: {
      backgroundColor: palette.secondary,
    },
    statusText: {
      fontSize: 10,
      fontWeight: '800',
    },
    publicText: {
      color: palette.successText,
    },
    hiddenText: {
      color: palette.text,
    },
    productPrice: {
      fontSize: 16,
      fontWeight: '800',
      color: palette.primary,
      marginTop: 8,
    },
    stockText: {
      color: palette.textMuted,
      fontSize: 12,
      marginTop: 4,
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginTop: 12,
    },
    actionButtonContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 5,
    },
    editButton: {
      backgroundColor: palette.surfaceSecondary,
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderRadius: 10,
    },
    editButtonText: {
      color: palette.primary,
      fontSize: 11,
      fontWeight: '800',
    },
    visibilityButton: {
      backgroundColor: palette.successBackground,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
    },
    visibilityButtonText: {
      color: palette.successText,
      fontSize: 11,
      fontWeight: '700',
    },
    emptyContainer: {
      alignItems: 'center',
      paddingVertical: 35,
      paddingHorizontal: 20,
    },
    emptyIcon: {
      fontSize: 44,
      marginBottom: 14,
    },
    emptyTitle: {
      color: palette.text,
      fontSize: 17,
      fontWeight: '800',
    },
    emptyDescription: {
      color: palette.textMuted,
      fontSize: 13,
      textAlign: 'center',
      marginTop: 8,
      lineHeight: 20,
    },
    emptyButton: {
      backgroundColor: palette.primary,
      borderRadius: 10,
      paddingHorizontal: 18,
      paddingVertical: 12,
      marginTop: 18,
    },
    emptyButtonText: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    errorBox: {
      backgroundColor: palette.dangerBackground,
      padding: 15,
      borderRadius: 12,
      marginBottom: 15,
      borderWidth: 1,
      borderColor: palette.dangerBorder,
    },
    errorText: {
      color: palette.dangerText,
    },
    retryText: {
      color: palette.primary,
      fontWeight: '800',
      marginTop: 8,
    },
    listContent: {
      paddingHorizontal: 20,
      paddingBottom: 35,
    },
    lockIcon: {
      marginBottom: 14,
    },
    noAccessTitle: {
      fontSize: 22,
      fontWeight: '800',
      color: palette.text,
    },
    noAccessText: {
      textAlign: 'center',
      color: palette.textSecondary,
      lineHeight: 22,
      marginTop: 10,
    },
    backButton: {
      marginTop: 20,
      backgroundColor: palette.primary,
      borderRadius: 10,
      paddingHorizontal: 25,
      paddingVertical: 12,
    },
    backButtonText: {
      color: '#FFFFFF',
      fontWeight: '800',
    },
    topBarLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    backIconButton: {
      width: 42,
      height: 42,
      borderWidth: 1,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });

// Compatibilitat amb la pantalla d'edició, que comparteix els estils del gestor.
export const productManagerStyles = createProductManagerStyles(Colors.light);
