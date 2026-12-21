import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import {
  FieldPlantingEditor,
  type EditablePlanting,
} from '@/components/FieldPlantingEditor';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: { number?: number }) =>
      values?.number ? `${key} ${values.number}` : key,
  }),
}));

jest.mock('@/components/PlantingHistoryEditor', () => ({
  CropSuggestInput: () => null,
}));

function Editor({
  onChange,
}: {
  onChange: (records: EditablePlanting[]) => void;
}) {
  const [records, setRecords] = useState<EditablePlanting[]>([
    { crop: 'Wheat', fao_id: '0372', period: 'last-year', section: 'North' },
  ]);
  return (
    <FieldPlantingEditor
      records={records}
      sectionNames={['North', 'South']}
      disabled={false}
      onChange={(next) => {
        setRecords(next);
        onChange(next);
      }}
    />
  );
}

it('preserves existing records when adding and assigning a crop', () => {
  const onChange = jest.fn();
  render(<Editor onChange={onChange} />);
  fireEvent.press(screen.getByText('settings.fieldPlanting.addCrop'));
  expect(onChange).toHaveBeenLastCalledWith([
    { crop: 'Wheat', fao_id: '0372', period: 'last-year', section: 'North' },
    { crop: '', period: 'current', section: 'North', needsFao: true },
  ]);
  fireEvent.press(screen.getAllByText('South')[1]);
  expect(onChange).toHaveBeenLastCalledWith([
    { crop: 'Wheat', fao_id: '0372', period: 'last-year', section: 'North' },
    { crop: '', period: 'current', section: 'South', needsFao: true },
  ]);
});
