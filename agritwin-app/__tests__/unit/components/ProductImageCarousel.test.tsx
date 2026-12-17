import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform, ScrollView, View } from 'react-native';

import { ProductImageCarousel } from '@/components/ProductImageCarousel';

jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match, name) =>
      String(options?.[name] ?? ''),
    );
  };
  return { useTranslation: () => ({ t }) };
});

describe('ProductImageCarousel', () => {
  const originalOS = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: originalOS,
    });
    jest.useRealTimers();
  });

  it('renders nothing when every image URL is empty', () => {
    const { toJSON } = render(
      <ProductImageCarousel images={['', '  ']} productName="Tomata" />,
    );

    expect(toJSON()).toBeNull();
  });

  it('shows a single image without pagination controls', () => {
    render(
      <ProductImageCarousel
        images={['https://example.test/tomato.jpg']}
        productName="Tomata"
      />,
    );

    expect(screen.getByLabelText('Imatge 1 de Tomata')).toBeTruthy();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByLabelText('Imatge següent')).toBeNull();
  });

  it('handles frame layout, scroll clamping, and image list changes', () => {
    const { rerender } = render(
      <ProductImageCarousel
        images={['one.jpg', 'two.jpg']}
        productName="Tomata"
      />,
    );
    const frame = screen
      .UNSAFE_getAllByType(View)
      .find((node) => typeof node.props.onLayout === 'function');
    act(() => {
      frame?.props.onLayout({
        nativeEvent: { layout: { width: 0, height: 0 } },
      });
      frame?.props.onLayout({
        nativeEvent: { layout: { width: 300, height: 200 } },
      });
    });
    let scroll = screen.UNSAFE_getByType(ScrollView);
    act(() => {
      scroll.props.onScroll({ nativeEvent: { contentOffset: { x: 900 } } });
    });
    expect(
      screen.getByLabelText('Mostra la imatge 2').props.accessibilityState
        .selected,
    ).toBe(true);

    scroll = screen.UNSAFE_getByType(ScrollView);
    act(() => {
      scroll.props.onScroll({ nativeEvent: { contentOffset: { x: -40 } } });
    });
    expect(
      screen.getByLabelText('Mostra la imatge 1').props.accessibilityState
        .selected,
    ).toBe(true);

    rerender(
      <ProductImageCarousel images={['replacement.jpg']} productName="Ceba" />,
    );
    expect(screen.getByLabelText('Imatge 1 de Ceba')).toBeTruthy();
  });

  it('navigates through images with arrows, dots and the web mouse wheel', () => {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    jest.useFakeTimers();
    render(
      <ProductImageCarousel
        images={[
          'https://example.test/one.jpg',
          'https://example.test/two.jpg',
          'https://example.test/three.jpg',
        ]}
        productName="Tomata"
      />,
    );

    const next = screen.getByLabelText('Imatge següent');
    fireEvent.press(next);
    expect(
      screen.getByLabelText('Mostra la imatge 2').props.accessibilityState,
    ).toEqual({ selected: true });

    fireEvent.press(screen.getByLabelText('Mostra la imatge 3'));
    expect(
      screen.getByLabelText('Mostra la imatge 3').props.accessibilityState,
    ).toEqual({ selected: true });
    fireEvent.press(screen.getByLabelText('Imatge següent'));
    expect(
      screen.getByLabelText('Mostra la imatge 3').props.accessibilityState,
    ).toEqual({ selected: true });

    const scroll = screen.UNSAFE_getByType(ScrollView);
    const event = {
      deltaX: -20,
      deltaY: 0,
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    };
    act(() => {
      (scroll.props as { onWheel: (value: typeof event) => void }).onWheel(
        event,
      );
    });
    expect(event.preventDefault).toHaveBeenCalled();
    expect(event.stopPropagation).toHaveBeenCalled();
    expect(
      screen.getByLabelText('Mostra la imatge 2').props.accessibilityState
        .selected,
    ).toBe(true);

    const lockedEvent = {
      ...event,
      preventDefault: jest.fn(),
      stopPropagation: jest.fn(),
    };
    act(() => {
      (scroll.props as { onWheel: (value: typeof event) => void }).onWheel(
        lockedEvent,
      );
    });
    expect(lockedEvent.preventDefault).not.toHaveBeenCalled();

    jest.advanceTimersByTime(420);
  });
});
