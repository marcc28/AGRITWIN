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
import { listFaoCrops, suggestFaoCrops } from '../../../src/services/api_crops';

jest.mock('../../../src/services/auth', () => ({ getAuth: jest.fn() }));
jest.mock('../../../src/services/api_crops', () => ({
  listFaoCrops: jest.fn(),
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

it('keeps one crop field for each zone', () => {
  const onDraftsChange = jest.fn();
  render(<Editor onDraftsChange={onDraftsChange} />);
  expect(screen.getByText('Zona 1')).toBeTruthy();
  expect(screen.getByText('Zona 2')).toBeTruthy();
  fireEvent.changeText(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1'),
    'Tomàquet',
  );
  fireEvent.changeText(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 2'),
    'Enciam',
  );
  expect(onDraftsChange).toHaveBeenLastCalledWith([
    expect.objectContaining({
      crop: 'Tomàquet',
      sections: ['Zona 1'],
    }),
    expect.objectContaining({
      crop: 'Enciam',
      sections: ['Zona 2'],
    }),
  ]);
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
    expect.objectContaining({
      crop: 'Toma',
      fao_id: null,
      sections: ['Zona 1'],
    }),
    expect.objectContaining({ sections: ['Zona 2'] }),
  ]);
  fireEvent.press(
    await screen.findByRole('button', { name: 'Tomate (FAO 0356)' }),
  );
  await waitFor(() =>
    expect(onDraftsChange).toHaveBeenLastCalledWith([
      expect.objectContaining({
        crop: 'Tomate',
        fao_id: '0356',
        sections: ['Zona 1'],
      }),
      expect.objectContaining({ sections: ['Zona 2'] }),
    ]),
  );
});

it('browses localized FAO crops when the input is focused', async () => {
  jest
    .mocked(getAuth)
    .mockResolvedValue({ token: 'token' } as Awaited<
      ReturnType<typeof getAuth>
    >);
  jest
    .mocked(listFaoCrops)
    .mockResolvedValue([
      { fao_id: '0356', name: 'Tomato', scientific_name: null },
    ]);
  render(<Editor />);
  fireEvent(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1'),
    'focus',
  );
  expect(
    await screen.findByRole('button', { name: 'Tomato (FAO 0356)' }),
  ).toBeTruthy();
  expect(listFaoCrops).toHaveBeenCalledWith('token', 'en');
});

it('loads the next page of the FAO catalog', async () => {
  jest
    .mocked(getAuth)
    .mockResolvedValue({ token: 'token' } as Awaited<
      ReturnType<typeof getAuth>
    >);
  jest
    .mocked(listFaoCrops)
    .mockResolvedValueOnce(
      Array.from({ length: 20 }, (_, i) => ({
        fao_id: String(i).padStart(4, '0'),
        name: `Crop ${i}`,
        scientific_name: null,
      })),
    )
    .mockResolvedValueOnce([
      { fao_id: '0020', name: 'Next crop', scientific_name: null },
    ]);
  render(<Editor />);
  fireEvent(
    screen.getByLabelText('settings.fieldPlanting.cropNumber 1'),
    'focus',
  );
  fireEvent.press(await screen.findByText('settings.manageCrops.loadMore'));
  expect(
    await screen.findByRole('button', { name: 'Next crop (FAO 0020)' }),
  ).toBeTruthy();
  expect(listFaoCrops).toHaveBeenLastCalledWith('token', 'en', 20);
});
