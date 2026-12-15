import React from 'react';
import { act, create } from 'react-test-renderer';
import { Pressable, Text } from 'react-native';
import CropGallery from '@/app/crop-gallery.web';
import NativeGallery from '@/app/crop-gallery';
import { botanicalModel } from '@/field-visualization/botanical';

const devGlobal = globalThis as typeof globalThis & { __DEV__: boolean };

jest.mock('react-native', () =>
  Object.create(
    jest.requireActual('react-native'),
    Object.getOwnPropertyDescriptors({
      Pressable: 'Pressable',
      Text: 'Text',
      View: 'View',
      ScrollView: 'ScrollView',
    }),
  ),
);
jest.mock('@react-three/fiber', () => ({
  Canvas: ({ children }: { children: React.ReactNode }) => children,
  useFrame: jest.fn(),
}));
jest.mock('@react-three/drei/core/OrbitControls', () => ({
  OrbitControls: () => null,
}));
jest.mock('@/field-visualization/botanical', () => ({
  botanicalModel: jest.fn(() => ({
    generator: 'test',
    geometry: { getAttribute: () => ({ count: 30 }) },
  })),
}));

test('selects species, profiles, detail and wind in the development gallery', () => {
  const previous = devGlobal.__DEV__;
  devGlobal.__DEV__ = true;
  let tree: ReturnType<typeof create>;
  act(() => {
    tree = create(<CropGallery />);
  });
  const press = (label: string) => {
    const button = tree!.root
      .findAllByType(Pressable)
      .find((item) =>
        item.findAllByType(Text).some((text) => text.props.children === label),
      );
    expect(button).toBeDefined();
    act(() => button!.props.onPress());
  };
  press('onion');
  expect(botanicalModel).toHaveBeenLastCalledWith('onion', 0, 0, undefined);
  press('Olea europaea');
  expect(botanicalModel).toHaveBeenLastCalledWith(
    'generic',
    0,
    0,
    expect.objectContaining({ id: 'Olea europaea' }),
  );
  press('LOD 2');
  press('Seed 0');
  press('Wind off');
  expect(botanicalModel).toHaveBeenLastCalledWith(
    'generic',
    2,
    1,
    expect.objectContaining({ id: 'Olea europaea' }),
  );
  act(() => tree!.unmount());
  devGlobal.__DEV__ = previous;
  expect(NativeGallery()).toBeNull();
});

test('hides the gallery outside development', () => {
  const previous = devGlobal.__DEV__;
  try {
    devGlobal.__DEV__ = false;
    let tree: ReturnType<typeof create>;
    act(() => {
      tree = create(<CropGallery />);
    });
    expect(tree!.toJSON()).toBeNull();
  } finally {
    devGlobal.__DEV__ = previous;
  }
});
