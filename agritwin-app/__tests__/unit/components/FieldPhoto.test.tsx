import React from 'react';

import { render, waitFor } from '@testing-library/react-native';

import { FieldPhoto } from '../../../src/components/FieldPhoto';
import { getField } from '../../../src/services/api';

jest.mock('../../../src/services/api', () => ({
  getField: jest.fn(async () => ({ id: 3, photo_data: null })),
}));

describe('FieldPhoto', () => {
  it('loads the field photo from the API', async () => {
    render(<FieldPhoto fieldId={3} />);
    await waitFor(() => {
      expect(getField).toHaveBeenCalledWith(3);
    });
  });
});
