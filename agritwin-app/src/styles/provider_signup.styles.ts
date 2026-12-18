import { StyleSheet } from 'react-native';
import { Colors } from '../constants/theme';

export const styles = StyleSheet.create({
  // Pantalla i contenidor
  providerScreen: {
    flexShrink: 1,
    backgroundColor: Colors.light.background,
  },

  providerScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 20,
  },

  providerContainer: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: Colors.light.surface,
    borderRadius: 40,
    padding: 30,
    borderWidth: 5,
    borderColor: Colors.light.surface,
    shadowColor: Colors.light.shadow,
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },

  // Títol i textos inicials
  heading: {
    textAlign: 'center',
    fontWeight: '900',
    fontSize: 30,
    color: Colors.light.primaryDark,
  },

  providerSubtitle: {
    textAlign: 'center',
    width: '100%',
    marginTop: 8,
    marginBottom: 12,
    color: Colors.light.textSecondary,
    fontSize: 16,
  },

  providerIntro: {
    textAlign: 'center',
    color: Colors.light.textSecondary,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 20,
  },

  // Seccions i camps
  providerSectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.light.primaryDark,
    marginTop: 20,
    marginBottom: 5,
  },

  providerFieldHint: {
    fontSize: 12,
    color: Colors.light.textMuted,
    marginTop: 5,
  },

  input: {
    width: '100%',
    height: 55,
    backgroundColor: Colors.light.surface,
    borderRadius: 20,
    paddingHorizontal: 20,
    marginTop: 15,
    shadowColor: Colors.light.inputShadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.8,
    shadowRadius: 8,
    elevation: 3,
    color: Colors.light.text,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  providerMultilineInput: {
    height: 110,
    paddingTop: 15,
    textAlignVertical: 'top',
  },

  // Checkboxes
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 8,
  },

  checkboxText: {
    flex: 1,
    color: Colors.light.text,
    fontSize: 13,
    marginLeft: 10,
  },

  // Tipus de compte
  providerAccountTypeSection: {
    marginTop: 18,
    padding: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  providerAccountTypeTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.light.primaryDark,
  },

  providerAccountTypeHint: {
    fontSize: 12,
    lineHeight: 18,
    color: Colors.light.textSecondary,
    marginTop: 2,
    marginLeft: 20,
  },

  providerAccountTypeSelected: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.primaryDark,
    marginTop: 10,
    flexShrink: 1,
  },

  // Botó de registre
  providerSignupButtonContainer: {
    marginTop: 25,
  },

  buttonWrapper: {
    width: '100%',
    borderRadius: 20,
    overflow: 'hidden',
  },

  button: {
    width: '100%',
    height: 55,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonText: {
    color: Colors.light.surface,
    fontWeight: 'bold',
    fontSize: 16,
  },

  // Enllaç per tornar al login
  signUpTextContainer: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
  },

  signUpNormalText: {
    color: Colors.light.textSecondary,
    fontSize: 14,
  },

  signUpLinkText: {
    color: Colors.light.link,
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Acceptació dels documents legals
  legalContainer: {
    marginTop: 5,
    marginBottom: 10,
  },

  legalText: {
    flex: 1,
    color: Colors.light.text,
    fontSize: 13,
    lineHeight: 21,
    marginLeft: 10,
  },

  legalLink: {
    color: Colors.light.link,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.light.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  modalContainer: {
    width: '100%',
    maxWidth: 500,
    maxHeight: '85%',
    backgroundColor: Colors.light.surface,
    borderRadius: 25,
    padding: 20,
    elevation: 10,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 15,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },

  modalTitleContainer: {
    flex: 1,
    marginRight: 10,
  },

  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.light.primaryDark,
  },

  modalVersion: {
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: 5,
  },

  modalCloseButton: {
    width: 35,
    height: 35,
    borderRadius: 18,
    backgroundColor: Colors.light.surfaceSecondary,
    justifyContent: 'center',
    alignItems: 'center',
  },

  modalCloseText: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.light.primaryDark,
  },

  modalLoading: {
    minHeight: 180,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },

  modalLoadingText: {
    color: Colors.light.textSecondary,
    fontSize: 14,
  },

  modalError: {
    padding: 20,
    alignItems: 'center',
  },

  modalErrorText: {
    color: Colors.light.dangerText,
    textAlign: 'center',
    fontSize: 14,
  },

  modalScroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  modalScrollContent: {
    paddingVertical: 10,
  },
  modalButton: {
    height: 48,
    backgroundColor: Colors.light.primary,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 15,
  },
  modalButtonText: {
    color: Colors.light.surface,
    fontSize: 15,
    fontWeight: '700',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 5,
    borderWidth: 2,
    borderColor: Colors.light.primaryDark,
    backgroundColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },

  checkboxChecked: {
    backgroundColor: 'transparent',
    borderColor: Colors.light.primary,
  },

  checkmark: {
    color: Colors.light.primaryDark,
    fontWeight: '900',
    fontSize: 17,
    lineHeight: 20,
  },
  accountTypeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },

  accountInfoButton: {
    padding: 0,
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
  },

  accountInfoIcon: {
    width: 14,
    height: 14,
  },
  accountTypeSelectedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    position: 'relative',
    alignSelf: 'stretch',
  },
  accountInfoAnchor: {
    position: 'relative',
    marginTop: 7,
    marginLeft: 4,
    zIndex: 5,
  },
  accountInfoPopover: {
    position: 'absolute',
    left: '50%',
    bottom: '100%',
    width: 180,
    marginLeft: -90,
    padding: 8,
    marginBottom: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surface,
    zIndex: 10,
    elevation: 2,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
  },
  accountInfoPopoverTitle: {
    color: Colors.light.primaryDark,
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 2,
  },
  accountInfoPopoverText: {
    color: Colors.light.textSecondary,
    fontSize: 10,
    lineHeight: 18,
  },
});

export const wizardStyles = StyleSheet.create({
  progress: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  progressSegment: {
    flex: 1,
    height: 5,
    borderRadius: 5,
    backgroundColor: Colors.light.border,
  },
  progressSegmentActive: {
    backgroundColor: Colors.light.primary,
  },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 16,
  },
  previousButton: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: Colors.light.border,
    borderRadius: 26,
  },
  previousText: {
    flexShrink: 1,
    color: Colors.light.primaryDark,
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  nextButton: {
    flex: 1,
    flexDirection: 'row',
    gap: 8,
  },
  error: {
    color: Colors.light.dangerText,
    fontSize: 13,
    marginTop: 12,
  },
});
