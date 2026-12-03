import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { FieldSectionPicker } from '../../../src/components/FieldSectionPicker';
import type { MapPoint } from '../../../src/components/field-location/types';

const mockPoints: MapPoint[] = [
  { lat: 0.1, lon: 0.1 },
  { lat: 0.1, lon: 0.2 },
  { lat: 0.2, lon: 0.2 },
];
const mockPickerProps = jest.fn();

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, args: { number: number }) => `Zone ${args.number}`,
  }),
}));

jest.mock('../../../src/components/FieldBoundaryPicker', () => {
  const { Pressable, Text } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return {
    FieldBoundaryPicker: (props: {
      onConfirm: (points: MapPoint[]) => void;
    }) => {
      mockPickerProps(props);
      return (
        <Pressable onPress={() => props.onConfirm(mockPoints)}>
          <Text>Confirm zone</Text>
        </Pressable>
      );
    },
  };
});

const boundary: MapPoint[] = [
  { lat: 0, lon: 0 },
  { lat: 0, lon: 1 },
  { lat: 1, lon: 1 },
];

describe('FieldSectionPicker', () => {
  beforeEach(() => jest.clearAllMocks());

  it('creates a zone while keeping the field and other zones fixed on the map', () => {
    const sections = [{ name: 'Zone 1', points: boundary }];
    const onChange = jest.fn();
    const onCancel = jest.fn();
    const { getByText } = render(
      <FieldSectionPicker
        point={null}
        sectionIndex={null}
        sections={sections}
        boundary={boundary}
        excludedZones={[mockPoints]}
        unit="m2"
        onChange={onChange}
        onCancel={onCancel}
      />,
    );
    expect(mockPickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialBoundary: [],
        contextBoundary: boundary,
        contextExcludedZones: [mockPoints],
        sections: [boundary],
        sectionMode: true,
      }),
    );
    fireEvent.press(getByText('Confirm zone'));
    expect(onChange).toHaveBeenCalledWith([
      ...sections,
      { name: 'Zone 2', points: mockPoints },
    ]);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('loads the selected stored zone for editing and preserves its name', () => {
    const sections = [
      { name: 'North', points: boundary },
      { name: 'South', points: mockPoints },
    ];
    const onChange = jest.fn();
    const { getByText } = render(
      <FieldSectionPicker
        point={null}
        sectionIndex={0}
        sections={sections}
        boundary={boundary}
        excludedZones={[]}
        unit="m2"
        onChange={onChange}
        onCancel={jest.fn()}
      />,
    );
    expect(mockPickerProps).toHaveBeenLastCalledWith(
      expect.objectContaining({
        initialBoundary: boundary,
        sections: [mockPoints],
        contextBoundary: boundary,
      }),
    );
    fireEvent.press(getByText('Confirm zone'));
    expect(onChange).toHaveBeenCalledWith([
      { name: 'North', points: mockPoints },
      sections[1],
    ]);
  });
});
