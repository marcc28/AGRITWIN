import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';
import { STRESS_COLOR } from '@/utils/waterSimulation';

const SWATCH = 14;

export const styles = StyleSheet.create({
  /* ---------- Garden top view ---------- */
  mutedText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
  },

  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },

  legendSwatch: {
    width: SWATCH,
    height: SWATCH,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },

  legendStress: {
    borderWidth: 3,
    borderColor: STRESS_COLOR,
  },

  legendText: {
    fontSize: 12,
    color: Colors.light.text,
    marginRight: 8,
  },

  unplacedBox: {
    marginTop: 12,
    gap: 6,
  },

  unplacedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
