import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { DiagnosisHistoryModal } from '../../../../src/components/diagnosis/DiagnosisHistoryModal';
import type { StoredDiagnosis } from '../../../../src/services/api_diagnosis';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { value?: number }) =>
      options?.value != null ? `${key}:${options.value}` : key,
    i18n: { language: 'ca' },
  }),
}));

const diagnosis: StoredDiagnosis = {
  id: 1,
  field_id: 1,
  created_at: '2026-11-30T10:00:00',
  healthy: false,
  name: 'Míldiu',
  confidence: 0.59,
  advice: 'Retira les fulles afectades.',
  photo_description: 'Fulla de tomatera amb taques marrons.',
  water: 'excess',
  light: 'ok',
  harvest: 'no_fruit',
  provider: 'plantnet',
};

describe('DiagnosisHistoryModal', () => {
  it('shows the saved result with the description of the photo', () => {
    render(<DiagnosisHistoryModal diagnosis={diagnosis} onClose={jest.fn()} />);

    expect(screen.getByText('Míldiu')).toBeTruthy();
    expect(screen.getByText('diagnosis.problem')).toBeTruthy();
    expect(screen.getByText('diagnosis.confidence:59')).toBeTruthy();
    expect(
      screen.getByText('Fulla de tomatera amb taques marrons.'),
    ).toBeTruthy();
    expect(screen.getByText('Retira les fulles afectades.')).toBeTruthy();
    expect(screen.getByText('diagnosis.water.excess')).toBeTruthy();
    expect(screen.getByText('diagnosis.harvest.no_fruit')).toBeTruthy();
  });

  it('shows the date of the diagnosis', () => {
    render(<DiagnosisHistoryModal diagnosis={diagnosis} onClose={jest.fn()} />);

    const date = new Date('2026-11-30T10:00:00Z').toLocaleString('ca', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
    expect(screen.getByText(date)).toBeTruthy();
  });

  it('closes with the close button', () => {
    const onClose = jest.fn();
    render(<DiagnosisHistoryModal diagnosis={diagnosis} onClose={onClose} />);

    fireEvent.press(screen.getByTestId('diagnosis-history-close'));

    expect(onClose).toHaveBeenCalled();
  });

  it('shows nothing when no diagnosis is open', () => {
    render(<DiagnosisHistoryModal diagnosis={null} onClose={jest.fn()} />);

    expect(screen.queryByTestId('diagnosis-history-detail')).toBeNull();
  });

  it('does not show an empty description box', () => {
    render(
      <DiagnosisHistoryModal
        diagnosis={{ ...diagnosis, photo_description: null }}
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByLabelText('diagnosis.history.photo')).toBeNull();
  });
});
