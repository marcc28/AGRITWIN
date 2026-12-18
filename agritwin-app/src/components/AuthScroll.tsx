import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { initialWindowMetrics } from 'react-native-safe-area-context';

import { Colors } from '../constants/theme';

/** Keeps auth forms reachable on short phones, landscape and with the keyboard open. */
export function AuthScroll({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const compact = width < 380;
  const top = initialWindowMetrics?.insets.top ?? 0;
  const bottom = initialWindowMetrics?.insets.bottom ?? 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.light.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          paddingHorizontal: compact ? 12 : 20,
          paddingTop: top + 12,
          paddingBottom: bottom + 16,
        }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function authCardStyle(width: number) {
  if (width >= 380) return null;
  return { padding: 16, paddingTop: 12, borderRadius: 28 };
}
