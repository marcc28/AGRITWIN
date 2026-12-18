import React from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';

let mockPathname = '/app/home';

jest.mock('expo-router', () => ({
  usePathname: () => mockPathname,
}));

import {
  resetSceneOwner,
  useSceneActive,
  type ScenePlace,
} from '@/hooks/use-scene-active';

function Probe({ place }: { place: ScenePlace }) {
  const active = useSceneActive(place);
  return <Text testID={place}>{active ? 'on' : 'off'}</Text>;
}

describe('useSceneActive', () => {
  beforeEach(() => {
    mockPathname = '/app/home';
    resetSceneOwner();
  });

  it('shows the home twin on entry and keeps every other view off', () => {
    render(
      <>
        <Probe place="home" />
        <Probe place="crops" />
        <Probe place="forecast" />
      </>,
    );

    expect(screen.getByTestId('home').props.children).toBe('on');
    expect(screen.getByTestId('crops').props.children).toBe('off');
    expect(screen.getByTestId('forecast').props.children).toBe('off');
  });

  it('moves the single view to the screen that is open', () => {
    const view = render(
      <>
        <Probe place="home" />
        <Probe place="crops" />
        <Probe place="forecast" />
      </>,
    );

    mockPathname = '/twin-forecast';
    view.rerender(
      <>
        <Probe place="home" />
        <Probe place="crops" />
        <Probe place="forecast" />
      </>,
    );

    expect(screen.getByTestId('home').props.children).toBe('off');
    expect(screen.getByTestId('crops').props.children).toBe('off');
    expect(screen.getByTestId('forecast').props.children).toBe('on');
  });

  it('lets only one instance draw when two claim the same screen', () => {
    render(
      <>
        <Probe place="home" />
        <Probe place="home" />
      </>,
    );

    const shown = screen
      .getAllByTestId('home')
      .map((node) => node.props.children);
    expect(shown.filter((value) => value === 'on')).toHaveLength(1);
  });
});
