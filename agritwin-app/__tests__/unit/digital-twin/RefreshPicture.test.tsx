import React from 'react';
import { render } from '@testing-library/react-native';

const mockInvalidate = jest.fn();

jest.mock('@react-three/fiber', () => ({
  useThree: (selector?: (state: { invalidate: () => void }) => unknown) => {
    const state = { invalidate: mockInvalidate };
    return typeof selector === 'function' ? selector(state) : state;
  },
}));

import RefreshPicture from '@/digital-twin/RefreshPicture';

test('draws one new frame when the garden picture changes', () => {
  const view = render(<RefreshPicture picture="calm" />);
  expect(mockInvalidate).toHaveBeenCalledTimes(1);

  view.rerender(<RefreshPicture picture="calm" />);
  expect(mockInvalidate).toHaveBeenCalledTimes(1);

  view.rerender(<RefreshPicture picture="rain" />);
  expect(mockInvalidate).toHaveBeenCalledTimes(2);
});
