import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@/components/DateField', () => ({ DateField: () => null }));

import { FieldCropsCard } from '@/components/FieldCropsCard';
import { FieldCropsCard as RecommendationCropsCard } from '@/components/FieldCropsCardRecomendation';
import type { FieldCrop, FieldZone } from '@/services/api_fieldCrops';
import { router } from 'expo-router';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (
      key: string,
      options?: { id?: string | number; defaultValue?: string },
    ) =>
      key === 'fieldCrops.crop'
        ? `Crop ${options?.id}`
        : (options?.defaultValue ?? key),
    i18n: { resolvedLanguage: 'ca' },
  }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const crop: FieldCrop = {
  id: 2,
  field_id: 8,
  crop_id: 4,
  field_name: 'Hort',
  crop_name: 'Ordi',
  planted_at: '2026-01-01',
  expected_harvest_at: '2026-06-01',
  status: 'planted',
};

describe('field crop cards', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders loading and error states, retries, and disables add', () => {
    const retry = jest.fn();
    const add = jest.fn();
    const loading = render(
      <FieldCropsCard
        state={{ status: 'loading', data: [] }}
        onRetry={retry}
        onAdd={add}
        addDisabled
      />,
    );
    expect(loading.getByText('fieldCrops.title')).toBeTruthy();
    loading.unmount();

    render(
      <FieldCropsCard
        state={{ status: 'error', data: [] }}
        onRetry={retry}
        onAdd={add}
      />,
    );
    fireEvent.press(screen.getByText('fieldCrops.retry'));
    fireEvent.press(screen.getByLabelText('settings.manageCrops.addCrop'));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(add).toHaveBeenCalledTimes(1);
    expect(screen.getByText('fieldCrops.loadError')).toBeTruthy();
  });

  it('renders empty and populated crops and opens field recommendations', () => {
    const add = jest.fn();
    const empty = render(
      <FieldCropsCard
        state={{ status: 'success', data: [] }}
        onRetry={jest.fn()}
        onAdd={add}
      />,
    );
    expect(empty.getByText('fieldCrops.empty')).toBeTruthy();
    empty.unmount();

    render(
      <FieldCropsCard
        state={{
          status: 'success',
          data: [
            crop,
            {
              ...crop,
              id: 3,
              crop_name: null,
              planted_at: null,
              expected_harvest_at: null,
            },
          ],
        }}
        onRetry={jest.fn()}
        onAdd={add}
      />,
    );
    expect(screen.getByText('Ordi')).toBeTruthy();
    expect(screen.getByText('Crop 4')).toBeTruthy();
    expect(
      screen.getByText('fieldCrops.expectedHarvest: 1/6/2026'),
    ).toBeTruthy();
    expect(screen.getByText(/fieldCrops.noDate/)).toBeTruthy();
    fireEvent.press(screen.getAllByLabelText('recommendations.open')[0]);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/recommendations/[fieldId]',
      params: { fieldId: '8', fieldName: 'Hort' },
    });
  });

  it('renders recommendation crop details without interaction', () => {
    render(
      <RecommendationCropsCard
        state={{ status: 'success', data: [crop] }}
        onRetry={jest.fn()}
      />,
    );
    expect(screen.getByText('Ordi')).toBeTruthy();
    expect(screen.getByText('fieldCrops.status: planted')).toBeTruthy();
  });

  it('renders a zone map, crop details, recommendations and zone deletion', () => {
    const zone: FieldZone = {
      id: 6,
      field_id: 8,
      name: 'East',
      points: [
        { lat: 42, lon: 1 },
        { lat: 42.1, lon: 1 },
        { lat: 42, lon: 1.1 },
      ],
      is_virtual: false,
    };
    const onDeleteZone = jest.fn();
    render(
      <FieldCropsCard
        state={{ status: 'success', data: [{ ...crop, zone_id: 6 }] }}
        zonesState={{ status: 'success', data: [zone] }}
        fieldName="Hort"
        onRetry={jest.fn()}
        onAdd={jest.fn()}
        onDeleteZone={onDeleteZone}
      />,
    );

    expect(screen.getByText('fieldCrops.zoneCount')).toBeTruthy();
    expect(screen.getByText('fieldCrops.perimeterPoints')).toBeTruthy();
    expect(screen.getByText('Ordi')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('settings.fieldExtras.deleteZone'));
    expect(onDeleteZone).toHaveBeenCalledWith(zone);
    fireEvent.press(screen.getByText('fieldCrops.viewRecommendations'));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/recommendations/[fieldId]',
      params: {
        fieldId: '8',
        fieldName: 'Hort',
        zoneId: '6',
        zoneName: 'East',
      },
    });
  });

  it('edits the crop of a zone on the same card', () => {
    const zone: FieldZone = {
      id: 6,
      field_id: 8,
      name: 'East',
      points: [],
      is_virtual: false,
    };
    render(
      <FieldCropsCard
        state={{ status: 'success', data: [{ ...crop, zone_id: 6 }] }}
        zonesState={{ status: 'success', data: [zone] }}
        onRetry={jest.fn()}
        onAdd={jest.fn()}
        editable
        fieldId={8}
        onCropsChanged={jest.fn()}
      />,
    );

    expect(screen.getByLabelText('fieldCrops.searchCrop')).toBeTruthy();
    expect(screen.getByRole('checkbox')).toBeTruthy();
  });

  it('shows a no-perimeter message and reports zone loading errors', () => {
    const zone: FieldZone = {
      id: 6,
      field_id: 8,
      name: 'East',
      points: [],
      is_virtual: false,
    };
    const retry = jest.fn();
    const { rerender } = render(
      <FieldCropsCard
        state={{ status: 'success', data: [] }}
        zonesState={{ status: 'success', data: [zone] }}
        onRetry={retry}
        onAdd={jest.fn()}
      />,
    );
    expect(screen.getByText('fieldCrops.noPerimeter')).toBeTruthy();

    rerender(
      <FieldCropsCard
        state={{ status: 'success', data: [] }}
        zonesState={{ status: 'error', data: [], error: 'Zones unavailable' }}
        onRetry={retry}
        onAdd={jest.fn()}
      />,
    );
    expect(screen.getByText('Zones unavailable')).toBeTruthy();
    fireEvent.press(screen.getByText('fieldCrops.retry'));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders all recommendation card states and retries errors', () => {
    const retry = jest.fn();
    const loading = render(
      <RecommendationCropsCard
        state={{ status: 'loading', data: [] }}
        onRetry={retry}
      />,
    );
    expect(loading.getByText('fieldCrops.title')).toBeTruthy();
    loading.unmount();

    const error = render(
      <RecommendationCropsCard
        state={{ status: 'error', data: [] }}
        onRetry={retry}
      />,
    );
    fireEvent.press(error.getByText('fieldCrops.retry'));
    expect(retry).toHaveBeenCalledTimes(1);
    error.unmount();

    render(
      <RecommendationCropsCard
        state={{ status: 'success', data: [] }}
        onRetry={retry}
      />,
    );
    expect(screen.getByText('fieldCrops.empty')).toBeTruthy();
  });
});
