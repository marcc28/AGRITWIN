import React from 'react';
import { render } from '@testing-library/react-native';

import PackagePlusIcon from '@/components/PackagePlusIcon';

describe('PackagePlusIcon', () => {
  it('uses default dimensions and color', () => {
    const { UNSAFE_getByType } = render(<PackagePlusIcon />);
    const svg = UNSAFE_getByType(require('react-native-svg').default);

    expect(svg.props.width).toBe(24);
    expect(svg.props.height).toBe(24);
    expect(svg.props.viewBox).toBe('0 0 24 24');
    expect(
      svg.findAllByType(require('react-native-svg').Path)[0].props.stroke,
    ).toBe('#000000');
  });

  it('passes custom size and color to every path', () => {
    const { UNSAFE_getByType } = render(
      <PackagePlusIcon size={36} color="#123456" />,
    );
    const svg = UNSAFE_getByType(require('react-native-svg').default);
    const paths = svg.findAllByType(require('react-native-svg').Path);

    expect(svg.props.width).toBe(36);
    expect(svg.props.height).toBe(36);
    expect(paths.length).toBeGreaterThan(0);
    expect(
      paths.every(
        (path: { props: { stroke: string } }) =>
          path.props.stroke === '#123456',
      ),
    ).toBe(true);
  });
});
