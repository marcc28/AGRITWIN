import React, { useImperativeHandle } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';

import MarketProductImages from '@/components/market/MarketProductImages';

// The texts of the component come from the Catalan locale.
jest.mock('react-i18next', () => {
  const locale = jest.requireActual('../../../i18n/locales/ca.json');
  const t = (key: string, options?: Record<string, unknown>) => {
    const value = key
      .split('.')
      .reduce((current: any, part) => current?.[part], locale);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_match, name) =>
      String(options?.[name] ?? `{{${name}}}`),
    );
  };
  return { useTranslation: () => ({ t }) };
});

interface MockDropNode {
  listeners: Map<string, EventListener>;
  addEventListener: jest.Mock;
  removeEventListener: jest.Mock;
}

const mockDropNode: MockDropNode = {
  listeners: new Map<string, EventListener>(),

  addEventListener: jest.fn((name: string, handler: EventListener) => {
    mockDropNode.listeners.set(name, handler);
  }),

  removeEventListener: jest.fn((name: string) => {
    mockDropNode.listeners.delete(name);
  }),
};

let mockProvideDropNode = true;

jest.mock('react-native', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const actual =
    jest.requireActual<typeof import('react-native')>('react-native');
  const View = React.forwardRef((props: any, ref: React.Ref<unknown>) => {
    React.useImperativeHandle(
      ref,
      () =>
        props.testID === 'market-product-image-dropzone' && mockProvideDropNode
          ? mockDropNode
          : null,
      [props.testID],
    );
    return React.createElement(actual.View, props);
  });
  return new Proxy(actual, {
    get(target, property) {
      return property === 'View' ? View : Reflect.get(target, property, target);
    },
  });
});

const colors = {
  primary: '#123456',
  text: '#111111',
  textMuted: '#666666',
  border: '#CCCCCC',
  surfaceSecondary: '#EEEEEE',
  dangerText: '#AA0000',
  dangerBackground: '#FFEEEE',
};

const makeAsset = (uri: string, assetId?: string): ImagePickerAsset => ({
  uri,
  assetId,
  width: 100,
  height: 100,
  type: 'image',
});

const dispatch = (name: string, event: Partial<DragEvent> = {}) => {
  const handler = mockDropNode.listeners.get(name);
  act(() => handler?.(event as DragEvent));
};

describe('MarketProductImages', () => {
  const originalPlatform = Object.getOwnPropertyDescriptor(Platform, 'OS');
  const originalCreateObjectURL = URL.createObjectURL;

  beforeEach(() => {
    mockDropNode.listeners.clear();
    mockProvideDropNode = true;
    mockDropNode.addEventListener.mockClear();
    mockDropNode.removeEventListener.mockClear();
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    URL.createObjectURL = jest.fn(
      (file: Blob) => `blob:${(file as File).name}`,
    );
  });

  afterEach(() => {
    if (originalPlatform)
      Object.defineProperty(Platform, 'OS', originalPlatform);
    URL.createObjectURL = originalCreateObjectURL;
  });

  it('renders desktop hint, existing and new images, and handles their actions', () => {
    const onAdd = jest.fn();
    const onDropImages = jest.fn();
    const onRemoveExisting = jest.fn();
    const onRemoveNew = jest.fn();
    render(
      <MarketProductImages
        existingImages={['https://example.test/old.jpg']}
        newImages={[makeAsset('file:///new.jpg')]}
        title="Product images"
        addLabel="Add images"
        onAdd={onAdd}
        onDropImages={onDropImages}
        onRemoveExisting={onRemoveExisting}
        onRemoveNew={onRemoveNew}
        colors={colors}
      />,
    );

    expect(screen.getByText('O arrossega les fotos aquí')).toBeTruthy();
    fireEvent.press(screen.getByRole('button', { name: 'Add images' }));
    fireEvent.press(screen.getByRole('button', { name: 'Eliminar la foto 1' }));
    fireEvent.press(
      screen.getByRole('button', { name: 'Eliminar la foto nova 1' }),
    );
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onRemoveExisting).toHaveBeenCalledWith(
      'https://example.test/old.jpg',
    );
    expect(onRemoveNew).toHaveBeenCalledWith(0);
    expect(mockDropNode.addEventListener).toHaveBeenCalledTimes(4);
  });

  it('ignores non-file drags and avoids going below zero drag depth', () => {
    const onDropImages = jest.fn();
    render(
      <MarketProductImages
        newImages={[]}
        title="Product images"
        addLabel="Add images"
        onAdd={jest.fn()}
        onDropImages={onDropImages}
        onRemoveNew={jest.fn()}
        colors={colors}
      />,
    );
    const preventDefault = jest.fn();

    dispatch('dragenter', {
      preventDefault,
      dataTransfer: { types: ['text/plain'] } as unknown as DataTransfer,
    });
    dispatch('dragover', {
      preventDefault,
      dataTransfer: { types: ['text/plain'] } as unknown as DataTransfer,
    });
    dispatch('dragleave', {
      preventDefault,
      dataTransfer: { types: ['text/plain'] } as unknown as DataTransfer,
    });
    dispatch('drop', {
      preventDefault,
      dataTransfer: {
        types: ['text/plain'],
        files: [],
      } as unknown as unknown as DataTransfer,
    });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(onDropImages).not.toHaveBeenCalled();

    dispatch('dragenter', {
      preventDefault,
      dataTransfer: { types: ['Files'] } as unknown as DataTransfer,
    });
    dispatch('dragenter', {
      preventDefault,
      dataTransfer: { types: ['Files'] } as unknown as DataTransfer,
    });
    expect(screen.getByText('Deixa anar les fotos aquí')).toBeTruthy();
    dispatch('dragleave', {
      preventDefault,
      dataTransfer: { types: ['Files'] } as unknown as DataTransfer,
    });
    expect(screen.getByText('Deixa anar les fotos aquí')).toBeTruthy();
    dispatch('dragleave', {
      preventDefault,
      dataTransfer: { types: ['Files'] } as unknown as DataTransfer,
    });
    expect(screen.queryByText('Deixa anar les fotos aquí')).toBeNull();
    dispatch('dragleave', {
      preventDefault,
      dataTransfer: { types: ['Files'] } as unknown as DataTransfer,
    });
    expect(preventDefault).toHaveBeenCalledTimes(5);
  });

  it('sets copy drop effect and appends supported files from desktop drops', () => {
    const onDropImages = jest.fn();
    render(
      <MarketProductImages
        newImages={[]}
        title="Product images"
        addLabel="Add images"
        onAdd={jest.fn()}
        onDropImages={onDropImages}
        onRemoveNew={jest.fn()}
        colors={colors}
      />,
    );
    const preventDefault = jest.fn();
    const overTransfer = { types: ['Files'], dropEffect: 'none' };
    dispatch('dragover', {
      preventDefault,
      dataTransfer: overTransfer as unknown as DataTransfer,
    });
    expect(overTransfer.dropEffect).toBe('copy');

    dispatch('drop', { preventDefault });
    dispatch('drop', {
      preventDefault,
      dataTransfer: {
        types: ['Files'],
        files: [],
      } as unknown as unknown as DataTransfer,
    });
    expect(onDropImages).not.toHaveBeenCalled();

    const files = [
      { name: 'tomato.PNG', size: 12, type: '' },
      { name: 'potato.jpg', size: 20, type: 'image/jpeg' },
      { name: 'notes.txt', size: 4, type: 'text/plain' },
    ] as File[];
    dispatch('drop', {
      preventDefault,
      dataTransfer: {
        types: ['Files'],
        files,
      } as unknown as unknown as DataTransfer,
    });

    expect(onDropImages).toHaveBeenCalledWith([
      expect.objectContaining({
        uri: 'blob:tomato.PNG',
        fileName: 'tomato.PNG',
        mimeType: 'image/png',
        file: files[0],
        type: 'image',
      }),
      expect.objectContaining({
        uri: 'blob:potato.jpg',
        fileName: 'potato.jpg',
        mimeType: 'image/jpeg',
        file: files[1],
      }),
    ]);
  });

  it('does not install drop handlers on native or when the ref has no node', () => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: 'android',
    });
    const view = render(
      <MarketProductImages
        newImages={[]}
        title="Product images"
        addLabel="Add images"
        onAdd={jest.fn()}
        onDropImages={jest.fn()}
        onRemoveNew={jest.fn()}
        colors={colors}
      />,
    );
    expect(screen.queryByText('O arrossega les fotos aquí')).toBeNull();
    expect(mockDropNode.addEventListener).not.toHaveBeenCalled();
    view.unmount();

    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    mockProvideDropNode = false;
    render(
      <MarketProductImages
        newImages={[]}
        title="Product images"
        addLabel="Add images"
        onAdd={jest.fn()}
        onDropImages={jest.fn()}
        onRemoveNew={jest.fn()}
        colors={colors}
      />,
    );
    expect(mockDropNode.addEventListener).not.toHaveBeenCalled();
  });

  it('omits existing-image removal controls and disables actions while saving', () => {
    const onAdd = jest.fn();
    render(
      <MarketProductImages
        existingImages={['https://example.test/kept.jpg']}
        newImages={[]}
        disabled
        title="Product images"
        addLabel="Add images"
        onAdd={onAdd}
        onDropImages={jest.fn()}
        onRemoveNew={jest.fn()}
        colors={colors}
      />,
    );

    expect(
      screen.queryByRole('button', { name: 'Eliminar la foto 1' }),
    ).toBeNull();
    const addButton = screen.getByRole('button', { name: 'Add images' });
    expect(addButton.props.accessibilityState.disabled).toBe(true);
    fireEvent.press(addButton);
    expect(onAdd).not.toHaveBeenCalled();
  });
});
