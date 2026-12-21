import { validatePlantingRecords } from '@/utils/validatePlantingRecords';
import type { EditablePlanting } from '@/components/FieldPlantingEditor';

const record: EditablePlanting = {
  id: 1,
  crop: 'Tomato',
  fao_id: '0356',
  period: 'current',
  section: 'North',
};

it('requires a selected FAO crop for changed records', () => {
  expect(
    validatePlantingRecords([{ ...record, needsFao: true, fao_id: null }], []),
  ).toBe('settings.fieldPlanting.pickFromList');
});

it('allows different zones and previous crops', () => {
  expect(
    validatePlantingRecords(
      [
        record,
        { ...record, id: 2, section: 'South' },
        { ...record, id: 3, period: 'last-year' },
      ],
      ['North', 'South'],
    ),
  ).toBeNull();
});

it('detects overlapping zones and whole-field crops', () => {
  expect(
    validatePlantingRecords(
      [record, { ...record, section: null }],
      ['North', 'South'],
    ),
  ).toBe('settings.fieldPlanting.zoneAlreadyHasCrop');
  expect(
    validatePlantingRecords(
      [
        { ...record, section: null },
        { ...record, section: null },
      ],
      [],
    ),
  ).toBe('settings.fieldPlanting.zoneAlreadyHasCrop');
});
