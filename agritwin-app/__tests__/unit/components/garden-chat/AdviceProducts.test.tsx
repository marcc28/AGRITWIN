import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';

import AdviceProducts from '@/components/garden-chat/AdviceProducts';
import type { GardenAdvice } from '@/services/api_waterQuestion';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key,
    i18n: { resolvedLanguage: 'it' },
  }),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const FERTILIZER = {
  id: 'aaaa-1',
  name: 'Adob orgànic',
  price: 12.5,
  image_url: 'https://example.com/adob.png',
};
const COMPOST = { id: 'aaaa-2', name: 'Compost', price: 6, image_url: null };

function advice(values: Partial<GardenAdvice>): GardenAdvice {
  return {
    topic: 'fertilizer',
    products: [],
    suggested_product_id: null,
    ...values,
  };
}

describe('AdviceProducts', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows the suggested product and opens its market page', () => {
    render(
      <AdviceProducts
        advice={advice({
          products: [FERTILIZER],
          suggested_product_id: FERTILIZER.id,
        })}
      />,
    );

    expect(screen.getByText('gardenChat.advice.suggested')).toBeTruthy();
    expect(screen.getByText('Adob orgànic')).toBeTruthy();
    expect(screen.getByText(/12,50/)).toBeTruthy();
    const card = screen.getByTestId('advice-product-aaaa-1');
    expect(card.props.accessibilityLabel).toBe(
      'gardenChat.advice.open:{"name":"Adob orgànic"}',
    );

    fireEvent.press(card);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/product/[id]',
      params: { id: 'aaaa-1' },
    });
  });

  it('lists every product found when nothing was suggested', () => {
    render(
      <AdviceProducts advice={advice({ products: [FERTILIZER, COMPOST] })} />,
    );

    expect(screen.getByText('gardenChat.advice.found')).toBeTruthy();
    expect(screen.getByTestId('advice-product-aaaa-2')).toBeTruthy();
    expect(screen.getByText('Compost')).toBeTruthy();
  });

  it('shows nothing without products', () => {
    render(<AdviceProducts advice={advice({})} />);

    expect(screen.queryByTestId('advice-products')).toBeNull();
  });
});
