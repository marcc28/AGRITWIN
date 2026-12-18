import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

import ConfirmDialog from '@/components/ConfirmDialog';

describe('ConfirmDialog', () => {
  it('shows its content and calls the supplied actions', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    render(
      <ConfirmDialog
        visible
        title="Eliminar"
        message="Vols eliminar-ho?"
        confirmText="Sí"
        cancelText="No"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByLabelText('Eliminar')).toBeTruthy();
    expect(screen.getByText('Vols eliminar-ho?')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'No' }));
    fireEvent.press(screen.getByRole('button', { name: 'Sí' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it.each(['danger', 'success', 'warning', 'info'] as const)(
    'renders the %s variant',
    (variant) => {
      render(
        <ConfirmDialog
          visible
          variant={variant}
          title={variant}
          message="Message"
          onConfirm={jest.fn()}
          onCancel={jest.fn()}
        />,
      );

      expect(screen.getByText(variant)).toBeTruthy();
      expect(screen.getByText('common.confirm')).toBeTruthy();
      expect(screen.getByText('common.dismiss')).toBeTruthy();
    },
  );
});
