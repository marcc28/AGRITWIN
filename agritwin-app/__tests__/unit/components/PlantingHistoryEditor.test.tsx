import React, { useState } from 'react';
import {
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';
import { PlantingHistoryEditor } from '../../../src/components/PlantingHistoryEditor';
import type { PlantingDraft } from '../../../src/utils/plantingHistory';
import { getAuth } from '../../../src/services/auth';
import { suggestFaoCrops } from '../../../src/services/api_crops';

jest.mock('../../../src/services/auth', () => ({ getAuth: jest.fn() }));
jest.mock('../../../src/services/api_crops', () => ({
  suggestFaoCrops: jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { number?: number }) =>
      values?.number ? `${key} ${values.number}` : key,
  }),
}));

function Editor({
  onDraftsChange,
}: {
  onDraftsChange?: (drafts: PlantingDraft[]) => void;
}) {
  const [drafts, setDrafts] = useState<PlantingDraft[]>([
    { id: 1, crop: '', period: 'current', sections: null },
  ]);
  return (
    <PlantingHistoryEditor
      drafts={drafts}
      onChange={(next) => {
        setDrafts(next);
        onDraftsChange?.(next);
      }}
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

it('accepts a crop only after choosing a FAO suggestion', async () => {
  jest
    .mocked(getAuth)
    .mockResolvedValue({ token: 'token' } as Awaited<
      ReturnType<typeof getAuth>
    >);
  jest.mocked(suggestFaoCrops).mockResolvedValue([
    {
      fao_id: '0356',
      name: 'Tomate',
      scientific_name: 'Solanum lycopersicum',
    },
  ]);
  const onDraftsChange = jest.fn();
  render(<Editor onDraftsChange={onDraftsChange} />);
  fireEvent.changeText(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1'),
    'Toma',
  );
  expect(onDraftsChange).toHaveBeenLastCalledWith([
    expect.objectContaining({ crop: 'Toma', fao_id: null }),
  ]);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Tomate (FAO 0356)' }),
  );
  await waitFor(() =>
    expect(onDraftsChange).toHaveBeenLastCalledWith([
      expect.objectContaining({ crop: 'Tomate', fao_id: '0356' }),
    ]),
  );
});
