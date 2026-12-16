import { StyleSheet } from 'react-native';

import { Colors } from '@/constants/theme';

const overlay = 'rgba(255,255,255,0.92)';

export const twinStyles = StyleSheet.create({
  card: {
    marginTop: 12,
  },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  title: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: Colors.light.textSecondary,
  },

  todayPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: Colors.light.surfaceSecondary,
  },

  livePill: {
    backgroundColor: '#FDECEA',
  },

  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#D93B30',
  },

  todayText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.primaryDark,
  },

  liveText: {
    color: '#B3261E',
    letterSpacing: 0.4,
  },

  subtitle: {
    marginTop: 4,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },

  stage: {
    marginTop: 10,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#dbe7ec',
  },

  stageAway: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  controls: {
    position: 'absolute',
    right: 8,
    top: 50,
    gap: 5,
  },

  control: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: overlay,
  },

  weatherBadge: {
    position: 'absolute',
    left: 8,
    top: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: overlay,
    maxWidth: '62%',
  },

  weatherBadgeTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.light.textSecondary,
    textTransform: 'uppercase',
  },

  weatherBadgeText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },

  modeSwitch: {
    position: 'absolute',
    right: 8,
    top: 8,
    flexDirection: 'row',
    padding: 3,
    borderRadius: 16,
    backgroundColor: overlay,
  },

  modeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 13,
  },

  modeButtonOn: {
    backgroundColor: Colors.light.primary,
  },

  modeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.primaryDark,
  },

  modeTextOn: {
    color: '#FFFFFF',
  },

  moistureLegend: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: overlay,
  },

  moistureLegendText: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.light.text,
  },

  moistureBar: {
    flexDirection: 'row',
    width: 80,
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },

  moistureBarStep: {
    flex: 1,
  },

  hint: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: 'rgba(30,40,30,0.62)',
    maxWidth: '80%',
  },

  hintText: {
    fontSize: 11,
    color: '#FFFFFF',
  },

  zoneLabel: {
    position: 'absolute',
    alignItems: 'center',
  },

  zoneLabelBubble: {
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    backgroundColor: overlay,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
    maxWidth: '100%',
  },

  zoneLabelSelected: {
    borderColor: '#E0B43A',
    borderWidth: 2,
  },

  zoneLabelTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.light.text,
  },

  zoneLabelText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },

  zoneLabelPin: {
    width: 2,
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.9)',
  },

  timeline: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },

  forecastButton: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: Colors.light.primary,
  },

  forecastButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  playButton: {
    marginTop: 2,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },

  timelineDays: {
    flex: 1,
  },

  track: {
    height: 24,
    justifyContent: 'center',
  },

  trackLine: {
    position: 'absolute',
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.border,
  },

  trackFill: {
    position: 'absolute',
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.light.primary,
  },

  trackStop: {
    position: 'absolute',
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.light.border,
    backgroundColor: '#FFFFFF',
  },

  trackStopDone: {
    borderColor: Colors.light.primary,
  },

  trackKnob: {
    width: 20,
    height: 20,
    marginLeft: -10,
    borderRadius: 10,
    borderWidth: 3,
    borderColor: Colors.light.primary,
    backgroundColor: '#FFFFFF',
  },

  dayDates: {
    flexDirection: 'row',
    marginTop: 6,
  },

  dayDateHit: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 2,
  },

  dayDateOnly: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  dayCards: {
    flexDirection: 'row',
    marginTop: 4,
  },

  dayCell: {
    flex: 1,
    paddingHorizontal: 3,
  },

  dayCard: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surface,
  },

  dayCardSelected: {
    borderColor: Colors.light.primary,
    borderWidth: 2,
    backgroundColor: '#EEF3EA',
  },

  dayName: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.textSecondary,
  },

  dayNameSelected: {
    color: Colors.light.primaryDark,
    fontWeight: '800',
  },

  dayDate: {
    fontSize: 10,
    color: Colors.light.textSecondary,
  },

  dayTemps: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },

  dayMoisture: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },

  dayMoistureText: {
    fontSize: 11,
    color: Colors.light.textSecondary,
  },

  statusBox: {
    marginTop: 8,
    gap: 2,
  },

  weather: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.light.text,
  },

  statusText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  message: {
    marginTop: 10,
    fontSize: 14,
    color: Colors.light.textSecondary,
  },

  retryButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: Colors.light.primary,
  },

  retryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },

  zones: {
    marginTop: 12,
    gap: 8,
  },

  zone: {
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.surface,
  },

  zoneSelected: {
    borderColor: Colors.light.primary,
    backgroundColor: '#EEF3EA',
  },

  zoneTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  zoneEmoji: {
    fontSize: 22,
  },

  zoneStageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  zoneName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },

  zoneStage: {
    flexShrink: 1,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  thirsty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#FBEBDD',
  },

  thirstyText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A4622E',
  },

  barTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.light.border,
    overflow: 'hidden',
  },

  barFill: {
    height: 6,
    borderRadius: 3,
  },

  moistureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },

  moistureValue: {
    width: 38,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '600',
    color: Colors.light.text,
  },

  detail: {
    marginTop: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F4F6EF',
    gap: 3,
  },

  detailTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.light.text,
  },

  detailText: {
    fontSize: 13,
    color: Colors.light.textSecondary,
  },

  warning: {
    fontSize: 13,
    color: '#A4622E',
  },

  legend: {
    marginTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 4,
  },

  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  legendText: {
    fontSize: 12,
    color: Colors.light.textSecondary,
  },

  fullscreen: {
    flex: 1,
    padding: 16,
    backgroundColor: Colors.light.background,
  },

  fullscreenHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
});
