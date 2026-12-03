import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PlantingHistoryEditor } from '../../../src/components/PlantingHistoryEditor';
import type { PlantingDraft } from '../../../src/utils/plantingHistory';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { number?: number }) =>
      values?.number ? `${key} ${values.number}` : key,
  }),
}));

function Editor() {
  const [drafts, setDrafts] = useState<PlantingDraft[]>([
    { id: 1, crop: '', period: 'current', sections: null },
  ]);
  return (
    <PlantingHistoryEditor
      drafts={drafts}
      onChange={setDrafts}
      sectionNames={['Zona 1', 'Zona 2']}
    />
  );
}

it('allows several crops, specific zones and all zones at once', () => {
  render(<Editor />);
  fireEvent.changeText(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1'),
    'Tomàquet',
  );
  fireEvent.press(screen.getByText('settings.fieldPlanting.addCrop'));
  fireEvent.changeText(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 2'),
    'Enciam',
  );

  const secondZone = screen.getAllByRole('button', { name: 'Zona 2' })[1];
  fireEvent.press(secondZone);
  expect(
    screen.getAllByRole('button', { name: 'Zona 2' })[1].props
      .accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getAllByRole('button', { name: 'Zona 1' })[1].props
      .accessibilityState.selected,
  ).toBe(false);

  fireEvent.press(
    screen.getAllByRole('button', {
      name: 'settings.fieldPlanting.allZones',
    })[1],
  );
  expect(
    screen.getAllByRole('button', { name: 'Zona 1' })[1].props
      .accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getAllByRole('button', { name: 'Zona 2' })[1].props
      .accessibilityState.selected,
  ).toBe(true);
  expect(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1').props.value,
  ).toBe('Tomàquet');
  expect(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 2').props.value,
  ).toBe('Enciam');
});
