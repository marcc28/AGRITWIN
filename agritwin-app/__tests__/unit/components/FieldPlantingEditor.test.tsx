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
  CropSuggestInput: ({ onChange }: { onChange: (patch: object) => void }) => {
    const { Pressable, Text } = require('react-native');
    return (
      <Pressable onPress={() => onChange({ crop: 'Tomato', fao_id: '0356' })}>
        <Text>Select tomato</Text>
      </Pressable>
    );
  },
}));

function Editor({
  onChange,
}: {
  onChange: (records: EditablePlanting[]) => void;
}) {
  const [records, setRecords] = useState<EditablePlanting[]>([
    {
      id: 0,
      crop: 'Wheat',
      fao_id: '0372',
      period: 'last-year',
      section: 'North',
    },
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
    {
      id: 0,
      crop: 'Wheat',
      fao_id: '0372',
      period: 'last-year',
      section: 'North',
    },
    { id: 1, crop: '', period: 'current', section: 'North', needsFao: true },
  ]);
  fireEvent.press(screen.getAllByText('South')[1]);
  expect(onChange).toHaveBeenLastCalledWith([
    {
      id: 0,
      crop: 'Wheat',
      fao_id: '0372',
      period: 'last-year',
      section: 'North',
    },
    { id: 1, crop: '', period: 'current', section: 'South', needsFao: true },
  ]);
});

it('changes crop, period and removes a record', () => {
  const onChange = jest.fn();
  render(<Editor onChange={onChange} />);
  fireEvent.press(screen.getByText('Select tomato'));
  expect(onChange).toHaveBeenLastCalledWith([
    expect.objectContaining({ crop: 'Tomato', fao_id: '0356', needsFao: true }),
  ]);
  fireEvent.press(screen.getByText('settings.fieldExtras.current'));
  expect(onChange).toHaveBeenLastCalledWith([
    expect.objectContaining({ period: 'current' }),
  ]);
  fireEvent.press(screen.getByText('settings.fieldPlanting.removeCrop 1'));
  expect(onChange).toHaveBeenLastCalledWith([]);
});
