import React from 'react';
import { Platform } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { DateField } from '@/components/DateField';

jest.mock('@expo/ui/datetimepicker', () => {
  throw new Error('Cannot find native module ExpoUI');
});

describe('DateField without the native calendar', () => {
  const previous = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: previous,
    });
  });

  it('keeps the screen open and accepts a typed date', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    const onChange = jest.fn();
    render(
      <DateField
        value="2026-03-04"
        onChange={onChange}
        placeholder="Planted"
      />,
    );

    expect(
      screen.getByRole('button', { name: /2026|març|March/i }),
    ).toBeTruthy();
    expect(screen.queryByTestId('date-field-manual')).toBeNull();
    fireEvent.press(screen.getByRole('button', { name: /2026|març|March/i }));
    fireEvent.changeText(screen.getByTestId('date-field-manual'), '2026-04-01');
    expect(onChange).toHaveBeenCalledWith('2026-04-01');
  });
});
