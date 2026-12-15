import React, { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ActivityIndicator } from 'react-native';
import { FieldCropForm } from '@/components/FieldCropForm';
import { getEditCropsStyles } from '@/styles/edit-crops.styles';
import type { Crop } from '@/services/api_crops';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@/components/DateField', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { TextInput } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    DateField: (props: { value: string; onChange: (value: string) => void }) =>
      React.createElement(TextInput, {
        value: props.value,
        onChangeText: props.onChange,
      }),
  };
});

const crops: Crop[] = [
  { id: '0356', fao_id: '0356', name: 'Tomàquet' } as Crop,
  { id: '0012', fao_id: '0012', name: 'Ceba' } as Crop,
  { id: 'invalid', name: 'Sense codi FAO' } as Crop,
];
const existing: FieldCrop[] = [
  { id: 21, crop_id: 2, zone_id: 7, crop_name: 'Ceba' } as FieldCrop,
];

const defaultZones = [
  { id: 9, field_id: 3, name: 'North', points: [], is_virtual: false },
  { id: 10, field_id: 3, name: 'South', points: [], is_virtual: false },
  { id: 11, field_id: 3, name: 'Whole field', points: [], is_virtual: true },
];

function Harness({
  show = true,
  availableCrops = crops,
  zones = defaultZones,
  existingCrops = existing,
  loadingCrops = false,
  saving = false,
  addingCrop = false,
  selectedZoneId = 9,
  onLoadMore = jest.fn(),
  onEditZoneCrop = jest.fn(),
  onSearchCrop = jest.fn(),
  setSelectedZoneId = jest.fn(),
}: {
  show?: boolean;
  availableCrops?: Crop[];
  zones?: FieldZone[];
  existingCrops?: FieldCrop[];
  loadingCrops?: boolean;
  saving?: boolean;
  addingCrop?: boolean;
  selectedZoneId?: number | null;
  onLoadMore?: jest.Mock;
  onEditZoneCrop?: jest.Mock;
  onSearchCrop?: jest.Mock;
  setSelectedZoneId?: jest.Mock;
}) {
  const [selectedId, setSelectedId] = useState('');
  const [selectedName, setSelectedName] = useState('');
  const [visible, setVisible] = useState(show);
  const [plantedAt, setPlantedAt] = useState('');
  const [harvestAt, setHarvestAt] = useState('');
  const [notes, setNotes] = useState('');
  return (
    <FieldCropForm
      styles={getEditCropsStyles(390, 844)}
      availableCrops={availableCrops}
      existingCrops={existingCrops}
      loadingCrops={loadingCrops}
      saving={saving}
      addingCrop={addingCrop}
      showCropForm={visible}
      setShowCropForm={setVisible}
      selectedCropId={selectedId}
      setSelectedCropId={setSelectedId}
      selectedCropName={selectedName}
      setSelectedCropName={setSelectedName}
      plantedAt={plantedAt}
      setPlantedAt={setPlantedAt}
      expectedHarvestAt={harvestAt}
      setExpectedHarvestAt={setHarvestAt}
      cropNotes={notes}
      setCropNotes={setNotes}
      onLoadMore={onLoadMore}
      onAdd={jest.fn()}
      onEditZoneCrop={onEditZoneCrop}
      onShowCropForm={jest.fn()}
      zones={zones}
      selectedZoneId={selectedZoneId}
      setSelectedZoneId={setSelectedZoneId}
      onSearchCrop={onSearchCrop}
    />
  );
}

describe('FieldCropForm', () => {
  it('searches FAO crops for a free zone and selects a result', () => {
    const onSearchCrop = jest.fn();
    render(<Harness onSearchCrop={onSearchCrop} />);
    expect(screen.getByText('North')).toBeTruthy();
    fireEvent.changeText(
      screen.getByLabelText('settings.manageCrops.searchFao'),
      'Tom',
    );
    fireEvent.press(screen.getByText('Tomàquet'));
    expect(screen.getByText(/Tomàquet/)).toBeTruthy();
    expect(onSearchCrop).toHaveBeenLastCalledWith('');
    expect(
      screen.getByText('settings.manageCrops.saveCrop').parent,
    ).toBeTruthy();
  });

  it('shows the add button when the form is collapsed', () => {
    render(<Harness show={false} />);
    expect(screen.getByText('settings.manageCrops.addCrop')).toBeTruthy();
  });

  it('hides virtual zones and lets the user choose an available physical zone', () => {
    const setSelectedZoneId = jest.fn();
    render(<Harness setSelectedZoneId={setSelectedZoneId} />);

    expect(screen.getByText('North')).toBeTruthy();
    expect(screen.getByText('South')).toBeTruthy();
    expect(screen.queryByText('Whole field')).toBeNull();
    fireEvent.press(screen.getByRole('radio', { name: /South/ }));
    expect(setSelectedZoneId).toHaveBeenCalledWith(10);
    fireEvent.press(screen.getByRole('radio', { name: /North/ }));
    expect(setSelectedZoneId).toHaveBeenCalledWith(null);
  });

  it('opens the occupying crop for an occupied zone', () => {
    const onEditZoneCrop = jest.fn();
    render(
      <Harness
        existingCrops={[
          { ...existing[0], zone_id: 9, crop_name: 'Ceba' },
        ]}
        onEditZoneCrop={onEditZoneCrop}
      />,
    );

    fireEvent.press(screen.getByRole('button', { name: /North/ }));
    expect(onEditZoneCrop).toHaveBeenCalledWith(
      expect.objectContaining({ id: 21, crop_name: 'Ceba', zone_id: 9 }),
    );
  });

  it('reports an empty search and forwards the search query', () => {
    const onSearchCrop = jest.fn();
    render(<Harness availableCrops={[]} onSearchCrop={onSearchCrop} />);
    const search = screen.getByLabelText('settings.manageCrops.searchFao');

    fireEvent.changeText(search, 'zz');
    expect(onSearchCrop).toHaveBeenCalledWith('zz');
    expect(screen.getByText('settings.manageCrops.noCropSearchResults'))
      .toBeTruthy();
  });

  it('shows a loading indicator for empty search results while searching', () => {
    render(<Harness loadingCrops availableCrops={[]} />);
    fireEvent.changeText(
      screen.getByLabelText('settings.manageCrops.searchFao'),
      'zz',
    );

    expect(screen.getByTestId('crop-selector-list')).toBeTruthy();
    expect(screen.UNSAFE_getByType(ActivityIndicator)).toBeTruthy();
    expect(screen.queryByText('settings.manageCrops.noCropSearchResults'))
      .toBeNull();
  });

  it.each([
    ['saving', { saving: true }],
    ['adding', { addingCrop: true }],
  ])('disables zone and crop inputs while %s', (_state, props) => {
    render(<Harness {...props} />);
    expect(
      screen.getByRole('radio', { name: /South/ }).props.accessibilityState
        .disabled,
    ).toBe(true);
    expect(
      screen.getByLabelText('settings.manageCrops.searchFao').props.editable,
    ).toBe(false);
  });
});
