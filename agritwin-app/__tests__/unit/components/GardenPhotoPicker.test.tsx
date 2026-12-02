import React from 'react';

import { fireEvent, render } from '@testing-library/react-native';

import { GardenPhotoPicker } from '../../../src/components/GardenPhotoPicker';

describe('GardenPhotoPicker', () => {
  it('removes a custom photo and restores the shared default', () => {
    const onChange = jest.fn();
    const { getByLabelText } = render(
      <GardenPhotoPicker
        photoData="data:image/png;base64,aGVsbG8="
        onChange={onChange}
        disabled={false}
        photoStyle={{}}
      />,
    );
    fireEvent.press(getByLabelText('settings.fieldExtras.removePhoto'));
    expect(onChange).toHaveBeenCalledWith(null);
  });
});
