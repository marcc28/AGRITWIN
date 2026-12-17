import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Modal as RNModal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type AlertVariant = 'danger' | 'success' | 'warning' | 'info';

type ConfirmDialogProps = {
  visible: boolean;
  variant?: AlertVariant;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmDialog({
  visible,
  variant = 'danger',
  title,
  message,
  confirmText,
  cancelText,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useTranslation();
  const confirmLabel = confirmText ?? t('common.confirm');
  const cancelLabel = cancelText ?? t('common.dismiss');
  const variantStyles = {
    danger: { container: styles.danger, text: styles.dangerText },
    success: { container: styles.success, text: styles.successText },
    warning: { container: styles.warning, text: styles.warningText },
    info: { container: styles.info, text: styles.infoText },
  }[variant];

  return (
    <RNModal
      visible={visible}
      transparent={true}
      animationType="fade"
      statusBarTranslucent={true}
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View
          style={styles.dialog}
          accessibilityRole="alert"
          accessibilityLabel={title}
        >
          <View style={[styles.alert, variantStyles.container]}>
            <Text style={[styles.title, variantStyles.text]}>{title}</Text>

            <Text style={[styles.message, variantStyles.text]}>{message}</Text>
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={({ pressed }) => [
                styles.button,
                styles.cancelButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.button,
                styles.confirmButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.confirmText}>{confirmLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </RNModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },

  dialog: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#ffffff',
    borderRadius: 12,
    padding: 18,
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },

  alert: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 6,
    padding: 12,
  },

  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },

  message: {
    fontSize: 14,
    lineHeight: 21,
  },

  danger: {
    backgroundColor: '#f8d7da',
    borderColor: '#f5c2c7',
  },

  dangerText: {
    color: '#842029',
  },

  success: {
    backgroundColor: '#d1e7dd',
    borderColor: '#a3cfbb',
  },

  successText: {
    color: '#0f5132',
  },

  warning: {
    backgroundColor: '#fff3cd',
    borderColor: '#ffecb5',
  },

  warningText: {
    color: '#664d03',
  },

  info: {
    backgroundColor: '#cff4fc',
    borderColor: '#b6effb',
  },

  infoText: {
    color: '#055160',
  },

  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 18,
  },

  button: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },

  cancelButton: {
    backgroundColor: '#e9ecef',
  },

  confirmButton: {
    backgroundColor: '#b02a37',
  },

  cancelText: {
    color: '#212529',
    fontWeight: '600',
  },

  confirmText: {
    color: '#ffffff',
    fontWeight: '600',
  },

  pressed: {
    opacity: 0.75,
  },
});
