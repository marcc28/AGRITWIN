import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FieldBoundaryPicker } from '../../../src/components/FieldBoundaryPicker';
const outer = [
  { lat: 0, lon: 0 },
  { lat: 0, lon: 0.001 },
  { lat: 0.001, lon: 0.001 },
  { lat: 0.001, lon: 0 },
];
const hole = [
  { lat: 0.0002, lon: 0.0002 },
  { lat: 0.0002, lon: 0.0004 },
  { lat: 0.0004, lon: 0.0004 },
  { lat: 0.0004, lon: 0.0002 },
];
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../../../src/components/field-location/MapCanvas', () => {
  const { Text, Pressable } =
    jest.requireActual<typeof import('react-native')>('react-native');
  return function MockMap({
    boundary = [],
    excludedZones = [],
    contextBoundary = [],
    contextExcludedZones = [],
    sectionMode = false,
    activeZone = null,
    readOnly,
    onBoundaryChange,
  }: {
    boundary?: { lat: number; lon: number }[];
    excludedZones?: { lat: number; lon: number }[][];
    contextBoundary?: { lat: number; lon: number }[];
    contextExcludedZones?: { lat: number; lon: number }[][];
    sectionMode?: boolean;
    activeZone?: number | null;
    readOnly?: boolean;
    onBoundaryChange: (p: { lat: number; lon: number }[]) => void;
  }) {
    const points = [
      { lat: 0.0002, lon: 0.0002 },
      { lat: 0.0002, lon: 0.0004 },
      { lat: 0.0004, lon: 0.0004 },
      { lat: 0.0004, lon: 0.0002 },
    ];
    return (
      <Pressable
        disabled={readOnly}
        onPress={() => {
          if (sectionMode && activeZone === null) {
            onBoundaryChange([...boundary, points[boundary.length % 4]]);
            return;
          }
          if (activeZone !== null)
            onBoundaryChange([
              ...(excludedZones[activeZone] ?? []),
              points[(excludedZones[activeZone]?.length ?? 0) % 4],
            ]);
        }}
      >
        <Text>{sectionMode ? 'Add section point' : 'Add exclusion point'}</Text>
        <Text>{`Fixed boundary: ${contextBoundary.length}; fixed exclusions: ${contextExcludedZones.length}`}</Text>
      </Pressable>
    );
  };
});
describe('Boundary picker exclusions', () => {
  it('keeps the complete field and exclusions fixed while editing a section', () => {
    const confirm = jest.fn();
    const section = [
      { lat: 0.0006, lon: 0.0006 },
      { lat: 0.0006, lon: 0.0008 },
      { lat: 0.0008, lon: 0.0008 },
      { lat: 0.0008, lon: 0.0006 },
    ];
    render(
      <FieldBoundaryPicker
        initialPoint={null}
        initialBoundary={section}
        initialExcludedZones={[]}
        contextBoundary={outer}
        contextExcludedZones={[hole]}
        sectionMode
        unit="m2"
        onConfirm={confirm}
        onCancel={jest.fn()}
      />,
    );
    expect(
      screen.getByText('Fixed boundary: 4; fixed exclusions: 1'),
    ).toBeTruthy();
    expect(
      screen.queryByText('settings.createField.boundary.addExclusion'),
    ).toBeNull();
    fireEvent.press(screen.getByText('settings.createField.boundary.confirm'));
    expect(confirm).toHaveBeenCalledWith(section, []);
  });
  it('prevents confirming a zone that overlaps an excluded area', () => {
    const confirm = jest.fn();
    render(
      <FieldBoundaryPicker
        initialPoint={null}
        initialBoundary={hole}
        contextBoundary={outer}
        contextExcludedZones={[hole]}
        sectionMode
        unit="m2"
        onConfirm={confirm}
        onCancel={jest.fn()}
      />,
    );
    expect(
      screen.getByText('settings.fieldPlanting.sectionOverlap'),
    ).toBeTruthy();
    fireEvent.press(screen.getByText('settings.createField.boundary.confirm'));
    expect(confirm).not.toHaveBeenCalled();
  });
  it('adds and confirms an interior excluded zone', () => {
    const confirm = jest.fn();
    render(
      <FieldBoundaryPicker
        initialPoint={null}
        initialBoundary={outer}
        unit="m2"
        onConfirm={confirm}
        onCancel={jest.fn()}
      />,
    );
    fireEvent.press(
      screen.getByText('settings.createField.boundary.addExclusion'),
    );
    expect(
      screen.getByText('settings.createField.boundary.confirm'),
    ).toBeDisabled();
    for (let i = 0; i < 4; i++)
      fireEvent.press(screen.getByText('Add exclusion point'));
    fireEvent.press(screen.getByText('settings.createField.boundary.confirm'));
    expect(confirm).toHaveBeenCalledWith(outer, [hole]);
  });
  it('prevents saving an excluded zone that touches the outer boundary', () => {
    render(
      <FieldBoundaryPicker
        initialPoint={null}
        initialBoundary={outer}
        initialExcludedZones={[[outer[0], ...hole.slice(1)]]}
        unit="m2"
        onConfirm={jest.fn()}
        onCancel={jest.fn()}
      />,
    );
    expect(
      screen.getByText('settings.createField.boundary.errors.outside'),
    ).toBeTruthy();
    expect(
      screen.getByText('settings.createField.boundary.confirm'),
    ).toBeDisabled();
  });
  it('keeps viewing a field read-only', () => {
    const confirm = jest.fn();
    render(
      <FieldBoundaryPicker
        initialPoint={null}
        initialBoundary={outer}
        initialExcludedZones={[hole]}
        unit="ha"
        readOnly
        onConfirm={confirm}
        onCancel={jest.fn()}
      />,
    );
    expect(
      screen.queryByText('settings.createField.boundary.addExclusion'),
    ).toBeNull();
    expect(
      screen.queryByText('settings.createField.boundary.confirm'),
    ).toBeNull();
    fireEvent.press(screen.getByText('Add exclusion point'));
    expect(confirm).not.toHaveBeenCalled();
  });
});
