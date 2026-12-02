import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { DiagnosisHistory } from '../../../../src/components/diagnosis/DiagnosisHistory';
import type { StoredDiagnosis } from '../../../../src/services/api_diagnosis';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, string>) =>
      options ? `${key}:${Object.values(options).join(',')}` : key,
    i18n: { language: 'ca' },
  }),
}));

function diagnosis(
  id: number,
  name: string,
  createdAt: string,
): StoredDiagnosis {
  return {
    id,
    field_id: 1,
    created_at: createdAt,
    healthy: id % 2 === 0,
    name,
    confidence: 0.9,
    advice: null,
    photo_description: 'Una fulla verda.',
    water: 'ok',
    light: 'ok',
    harvest: 'unknown',
    provider: 'gemini',
  };
}

const newest = diagnosis(2, 'Tomàquet', '2026-11-30T10:00:00');
const oldest = diagnosis(1, 'Míldiu', '2026-11-29T09:00:00');

function renderHistory(
  props: Partial<React.ComponentProps<typeof DiagnosisHistory>> = {},
) {
  const onOpen = jest.fn();
  const onRetry = jest.fn();
  render(
    <DiagnosisHistory
      fieldName="Hort"
      status="success"
      diagnoses={[newest, oldest]}
      onOpen={onOpen}
      onRetry={onRetry}
      {...props}
    />,
  );
  return { onOpen, onRetry };
}

describe('DiagnosisHistory', () => {
  it('shows the garden in the title', () => {
    renderHistory();

    expect(
      screen.getByText('diagnosis.history.titleWithField:Hort'),
    ).toBeTruthy();
  });

  it('keeps the order it receives, newest first', () => {
    renderHistory();

    const rows = screen.getAllByRole('button');
    expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
      'diagnosis.history.open:Tomàquet',
      'diagnosis.history.open:Míldiu',
    ]);
  });

  it('does not show the description of the photo in the list', () => {
    renderHistory();

    expect(screen.queryByText('Una fulla verda.')).toBeNull();
  });

  it('opens the diagnosis that is pressed', () => {
    const { onOpen } = renderHistory();

    fireEvent.press(screen.getByTestId('diagnosis-history-1'));

    expect(onOpen).toHaveBeenCalledWith(oldest);
  });

  it('shows a message when the garden has no diagnoses', () => {
    renderHistory({ diagnoses: [] });

    expect(screen.getByText('diagnosis.history.empty')).toBeTruthy();
  });

  it('shows a spinner while it loads', () => {
    renderHistory({ status: 'loading', diagnoses: [] });

    expect(screen.getByTestId('diagnosis-history-loading')).toBeTruthy();
  });

  it('lets the user try again when the history cannot be loaded', () => {
    const { onRetry } = renderHistory({ status: 'error', diagnoses: [] });

    expect(screen.getByText('diagnosis.history.error')).toBeTruthy();
    fireEvent.press(screen.getByText('diagnosis.retry'));
    expect(onRetry).toHaveBeenCalled();
  });

  it('uses the plain title when there is no garden', () => {
    renderHistory({ fieldName: null });

    expect(screen.getByText('diagnosis.history.title')).toBeTruthy();
  });
});
