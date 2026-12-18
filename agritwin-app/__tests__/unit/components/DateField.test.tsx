import React from 'react';
import { Platform } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import DateTimePicker from '@expo/ui/datetimepicker';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import { DateField } from '@/components/DateField';

jest.mock('@expo/ui/datetimepicker', () => jest.fn(() => null));

const picker = DateTimePicker as jest.Mock;
const originalPlatformDescriptor = Object.getOwnPropertyDescriptor(
  Platform,
  'OS',
);

function setPlatform(os: string) {
  Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
}

afterEach(() => {
  jest.clearAllMocks();
  if (originalPlatformDescriptor) {
    Object.defineProperty(Platform, 'OS', originalPlatformDescriptor);
  }
});

describe('DateField', () => {
  it('renders an accessible web date input with bounds and forwards changes', () => {
    setPlatform('web');
    const onChange = jest.fn();
    render(
      <DateField
        value="2026-01-10"
        onChange={onChange}
        placeholder="Plantat el"
        minimumDate="2026-01-01"
        maximumDate="2026-12-31"
      />,
    );
    const input = screen.getByLabelText('Plantat el');
    expect(input.props).toMatchObject({
      type: 'date',
      value: '2026-01-10',
      min: '2026-01-01',
      max: '2026-12-31',
    });
    input.props.onChange({ currentTarget: { value: '2026-02-03' } });
    expect(onChange).toHaveBeenCalledWith('2026-02-03');
  });

  it('renders a disabled web input with no optional date bounds', () => {
    setPlatform('web');
    render(
      <DateField
        value=""
        onChange={jest.fn()}
        placeholder="Harvest"
        disabled
      />,
    );
    expect(screen.getByLabelText('Harvest').props).toMatchObject({
      disabled: true,
      min: undefined,
      max: undefined,
    });
  });

  it('lets iOS users stage a date, cancel, or confirm it', () => {
    setPlatform('ios');
    const onChange = jest.fn();
    render(
      <DateField
        value="invalid"
        onChange={onChange}
        placeholder="Plantat el"
        minimumDate="bad"
        maximumDate="2026-12-31"
      />,
    );
    expect(screen.getByText('Plantat el')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Plantat el' }));
    const props = picker.mock.calls[picker.mock.calls.length - 1][0];
    expect(props).toMatchObject({
      mode: 'date',
      display: 'spinner',
      minimumDate: undefined,
      maximumDate: expect.any(Date),
    });
    act(() => props.onValueChange({}, null));
    act(() => props.onValueChange({}, new Date(2026, 1, 3)));
    fireEvent.press(screen.getByText('common.dismiss'));
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.press(screen.getByRole('button', { name: 'Plantat el' }));
    const reopenedProps = picker.mock.calls[picker.mock.calls.length - 1][0];
    act(() => reopenedProps.onValueChange({}, new Date(2026, 1, 3)));
    fireEvent.press(screen.getByText('common.done'));
    expect(onChange).toHaveBeenCalledWith('2026-02-03');
  });

  it('accepts a typed date on Android and never opens the native dialog', () => {
    setPlatform('android');
    const onChange = jest.fn();
    render(
      <DateField
        value="2026-03-04"
        onChange={onChange}
        placeholder="Plantat el"
      />,
    );
    const input = screen.getByTestId('date-field-manual');
    expect(input.props.accessibilityLabel).toBe('Plantat el');
    expect(input.props.value).toBe('2026-03-04');
    fireEvent.changeText(input, '2026-05-06');
    expect(onChange).toHaveBeenCalledWith('2026-05-06');
    expect(picker).not.toHaveBeenCalled();
  });

  it('shows the date placeholder when Android has no value yet', () => {
    setPlatform('android');
    render(<DateField value="" onChange={jest.fn()} placeholder="Harvest" />);
    expect(screen.getByTestId('date-field-manual').props).toMatchObject({
      accessibilityLabel: 'Harvest',
      placeholder: 'YYYY-MM-DD',
      value: '',
    });
    expect(picker).not.toHaveBeenCalled();
  });

  it('keeps the Android date field closed to typing when it is disabled', () => {
    setPlatform('android');
    render(
      <DateField
        value="2026-03-04"
        onChange={jest.fn()}
        placeholder="Plantat el"
        disabled
      />,
    );
    expect(screen.getByTestId('date-field-manual').props.editable).toBe(false);
    expect(picker).not.toHaveBeenCalled();
  });
});
