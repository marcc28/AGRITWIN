import React from 'react';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react-native';

import { ZoneCropEditor } from '@/components/ZoneCropEditor';
import { getAuth } from '@/services/auth';
import {
  listFaoCrops,
  resolveFaoCrop,
  suggestFaoCrops,
} from '@/services/api_crops';
import {
  createFieldCrop,
  deleteFieldCrop,
  updateFieldCrop,
} from '@/services/api_fieldCrops';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: 'es', resolvedLanguage: 'es' },
  }),
}));

jest.mock('@/components/DateField', () => {
  const React = require('react');
  const { TextInput } = require('react-native');
  return {
    DateField: ({
      value,
      onChange,
      placeholder,
    }: {
      value: string;
      onChange: (value: string) => void;
      placeholder: string;
    }) =>
      React.createElement(TextInput, {
        accessibilityLabel: placeholder,
        value,
        onChangeText: onChange,
      }),
  };
});

jest.mock('@/services/auth', () => ({ getAuth: jest.fn() }));
jest.mock('@/services/api_crops', () => ({
  listFaoCrops: jest.fn(),
  suggestFaoCrops: jest.fn(),
  resolveFaoCrop: jest.fn(),
}));
jest.mock('@/services/api_fieldCrops', () => ({
  createFieldCrop: jest.fn(),
  updateFieldCrop: jest.fn(),
  deleteFieldCrop: jest.fn(),
}));

const crop = {
  id: 4,
  field_id: 7,
  zone_id: 3,
  crop_id: 9,
  crop_fao_id: '0112',
  crop_name: 'Tomate',
  field_name: 'Hort',
  planted_at: '2026-03-01',
  expected_harvest_at: '2026-07-01',
  status: 'planted',
};

describe('ZoneCropEditor', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getAuth).mockResolvedValue({
      token: 'token',
      refreshToken: null,
      username: 'ana',
    });
  });

  it('searches only after two letters and saves the chosen crop in an empty zone', async () => {
    jest.useFakeTimers();
    jest.mocked(suggestFaoCrops).mockResolvedValue([
      {
        fao_id: '0112',
        name: 'Tomate',
        scientific_name: 'Solanum lycopersicum',
      },
    ]);
    jest.mocked(resolveFaoCrop).mockResolvedValue({
      id: 9,
      name: 'Tomate',
      scientific_name: 'Solanum lycopersicum',
      category: '',
      fao_id: '0112',
    });
    const onChanged = jest.fn();
    render(
      <ZoneCropEditor
        fieldId={7}
        zoneId={3}
        crop={null}
        onChanged={onChanged}
      />,
    );

    fireEvent.changeText(screen.getByLabelText('fieldCrops.searchCrop'), 'T');
    expect(screen.getByText('fieldCrops.searchHint')).toBeTruthy();
    expect(suggestFaoCrops).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('fieldCrops.searchCrop'), 'To');
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(screen.getByText('Solanum lycopersicum')).toBeTruthy();
    jest.useRealTimers();
    fireEvent.press(screen.getByLabelText('Tomate'));
    fireEvent.press(screen.getByText('fieldCrops.saveZone'));

    await waitFor(() => expect(createFieldCrop).toHaveBeenCalled());
    expect(resolveFaoCrop).toHaveBeenCalledWith(
      {
        fao_id: '0112',
        name: 'Tomate',
        scientific_name: 'Solanum lycopersicum',
      },
      'token',
    );
    expect(createFieldCrop).toHaveBeenCalledWith(
      expect.objectContaining({ field_id: 7, zone_id: 3, crop_id: 9 }),
      'token',
    );
    expect(onChanged).toHaveBeenCalled();
  });

  it('updates dates of the crop already in the zone without searching the catalog', async () => {
    const onChanged = jest.fn();
    render(
      <ZoneCropEditor
        fieldId={7}
        zoneId={3}
        crop={crop}
        onChanged={onChanged}
      />,
    );

    expect(screen.getByText('Tomate')).toBeTruthy();
    expect(screen.getByRole('checkbox')).toBeTruthy();
    fireEvent.changeText(
      screen.getAllByLabelText('settings.manageCrops.selectDate')[0],
      '2026-03-02',
    );
    fireEvent.press(screen.getByText('fieldCrops.saveZone'));

    await waitFor(() => expect(updateFieldCrop).toHaveBeenCalled());
    expect(suggestFaoCrops).not.toHaveBeenCalled();
    expect(resolveFaoCrop).not.toHaveBeenCalled();
    expect(updateFieldCrop).toHaveBeenCalledWith(
      4,
      expect.objectContaining({
        crop_id: 9,
        planted_at: '2026-03-02',
      }),
      'token',
    );
  });

  it('removes the crop when the harvest box is checked', async () => {
    const onChanged = jest.fn();
    render(
      <ZoneCropEditor
        fieldId={7}
        zoneId={3}
        crop={crop}
        onChanged={onChanged}
      />,
    );

    fireEvent.press(screen.getByRole('checkbox'));
    await waitFor(() =>
      expect(deleteFieldCrop).toHaveBeenCalledWith(4, 'token'),
    );
    expect(onChanged).toHaveBeenCalled();
  });
});

it('browses the FAO catalog in the active app language', async () => {
  jest
    .mocked(getAuth)
    .mockResolvedValue({ token: 'token', refreshToken: null, username: 'ana' });
  jest
    .mocked(listFaoCrops)
    .mockResolvedValue([
      { fao_id: '0356', name: 'Tomate', scientific_name: null },
    ]);
  render(
    <ZoneCropEditor fieldId={7} zoneId={3} crop={null} onChanged={jest.fn()} />,
  );
  fireEvent(screen.getByLabelText('fieldCrops.searchCrop'), 'focus');
  expect(await screen.findByText('Tomate')).toBeTruthy();
  expect(listFaoCrops).toHaveBeenCalledWith('token', 'es');
});
