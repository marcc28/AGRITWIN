/** @jest-environment jsdom */
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as L from 'leaflet';

import MapCanvas from '../../../src/components/field-location/MapCanvas.web';

jest.mock('leaflet', () => ({
  map: jest.fn(),
  circleMarker: jest.fn(),
  tileLayer: jest.fn(),
  layerGroup: jest.fn(),
  polygon: jest.fn(),
  polyline: jest.fn(),
  latLngBounds: jest.fn((points) => points),
}));
jest.mock('leaflet/dist/leaflet.css', () => ({}));
jest.mock('../../../src/components/field-location/loadLeaflet', () => ({
  loadLeaflet: () => Promise.resolve(jest.requireMock('leaflet')),
}));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const listeners: Record<string, (...args: unknown[]) => void> = {};
const mockMap = {
  setView: jest.fn().mockReturnThis(),
  fitBounds: jest.fn(),
  getZoom: () => 6,
  on: jest.fn((event: string, callback: (...args: unknown[]) => void) => {
    listeners[event] = callback;
  }),
  remove: jest.fn(),
  invalidateSize: jest.fn(),
};
const mockMarker = {
  setLatLng: jest.fn().mockReturnThis(),
  addTo: jest.fn().mockReturnThis(),
};
const mockGroup = {
  addTo: jest.fn().mockReturnThis(),
  clearLayers: jest.fn(),
};
const mockTiles = {
  on: jest.fn(function (
    this: unknown,
    event: string,
    callback: (...args: unknown[]) => void,
  ) {
    listeners[event] = callback;
    return this;
  }),
  addTo: jest.fn().mockReturnThis(),
};

describe('OpenStreetMap web point selection', () => {
  let root: Root;
  let container: HTMLDivElement;
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    mockMap.setView.mockReturnThis();
    mockMarker.setLatLng.mockReturnThis();
    mockMarker.addTo.mockReturnThis();
    mockTiles.addTo.mockReturnThis();
    mockMap.on.mockImplementation((event, callback) => {
      listeners[event] = callback;
    });
    mockTiles.on.mockImplementation(function (this: unknown, event, callback) {
      listeners[event] = callback;
      return this;
    });
    Object.keys(listeners).forEach((key) => delete listeners[key]);
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    jest.mocked(L.map).mockReturnValue(mockMap as unknown as L.Map);
    jest
      .mocked(L.circleMarker)
      .mockReturnValue(mockMarker as unknown as L.CircleMarker);
    jest
      .mocked(L.tileLayer)
      .mockReturnValue(mockTiles as unknown as L.TileLayer);
    jest
      .mocked(L.layerGroup)
      .mockReturnValue(mockGroup as unknown as L.LayerGroup);
    jest.mocked(L.polygon).mockReturnValue(mockMarker as unknown as L.Polygon);
    jest
      .mocked(L.polyline)
      .mockReturnValue(mockMarker as unknown as L.Polyline);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    jest.useRealTimers();
  });

  it('loads a map without keys and includes visible provider attribution', async () => {
    await act(async () =>
      root.render(<MapCanvas point={null} onSelect={jest.fn()} />),
    );
    expect(L.tileLayer).toHaveBeenCalledWith(
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      expect.objectContaining({
        attribution: expect.stringContaining('OpenStreetMap contributors'),
        keepBuffer: 0,
        maxZoom: 19,
      }),
    );
    await act(async () => listeners.tileload());
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('passes clicked coordinates to the picker and updates the marker', async () => {
    const onSelect = jest.fn();
    await act(async () =>
      root.render(<MapCanvas point={null} onSelect={onSelect} />),
    );
    await act(async () =>
      listeners.click({ latlng: { wrap: () => ({ lat: 42.5, lng: 1.5 }) } }),
    );
    expect(onSelect).toHaveBeenCalledWith({ lat: 42.5, lon: 1.5 });
    await act(async () =>
      root.render(
        <MapCanvas point={{ lat: 42.5, lon: 1.5 }} onSelect={onSelect} />,
      ),
    );
    expect(mockMarker.setLatLng).toHaveBeenCalledWith([42.5, 1.5]);
    expect(mockMap.setView).toHaveBeenLastCalledWith([42.5, 1.5], 15);
  });

  it('keeps an existing point visible when the picker reopens and cleans up the map', async () => {
    await act(async () =>
      root.render(
        <MapCanvas point={{ lat: 42.5, lon: 1.5 }} onSelect={jest.fn()} />,
      ),
    );
    expect(mockMap.setView).toHaveBeenCalledWith([42.5, 1.5], 15);
    expect(mockMarker.addTo).toHaveBeenCalledWith(mockMap);
    await act(async () => root.unmount());
    expect(mockMap.remove).toHaveBeenCalledTimes(1);
    root = createRoot(container);
  });

  it('shows a fallback when map initialization fails', async () => {
    jest.mocked(L.map).mockImplementationOnce(() => {
      throw new Error('unavailable');
    });
    await act(async () =>
      root.render(<MapCanvas point={null} onSelect={jest.fn()} />),
    );
    expect(container.textContent).toContain(
      'settings.createField.map.loadError',
    );
  });

  it('shows a fallback on tile failure and recovers when tiles arrive', async () => {
    await act(async () =>
      root.render(<MapCanvas point={null} onSelect={jest.fn()} />),
    );
    await act(async () => listeners.tileerror());
    expect(container.textContent).toContain(
      'settings.createField.map.loadError',
    );
    await act(async () => listeners.tileload());
    expect(container.querySelector('[role="status"]')).toBeNull();
  });

  it('shows a fallback when the map never becomes ready', async () => {
    await act(async () =>
      root.render(<MapCanvas point={null} onSelect={jest.fn()} />),
    );
    await act(async () => jest.advanceTimersByTime(15000));
    expect(container.textContent).toContain(
      'settings.createField.map.loadError',
    );
  });

  it('draws the fixed field, excluded area and stored zones when editing', async () => {
    const outer = [
      { lat: 0, lon: 0 },
      { lat: 0, lon: 1 },
      { lat: 1, lon: 1 },
      { lat: 1, lon: 0 },
    ];
    const hole = [
      { lat: 0.1, lon: 0.1 },
      { lat: 0.1, lon: 0.2 },
      { lat: 0.2, lon: 0.2 },
    ];
    const zone = [
      { lat: 0.3, lon: 0.3 },
      { lat: 0.3, lon: 0.6 },
      { lat: 0.6, lon: 0.6 },
    ];
    const storedZone = [
      { lat: 0.7, lon: 0.3 },
      { lat: 0.7, lon: 0.6 },
      { lat: 0.9, lon: 0.6 },
    ];
    const onBoundaryChange = jest.fn();
    await act(async () =>
      root.render(
        <MapCanvas
          point={null}
          onSelect={jest.fn()}
          boundary={zone}
          onBoundaryChange={onBoundaryChange}
          sections={[storedZone]}
          contextBoundary={outer}
          contextExcludedZones={[hole]}
          sectionMode
        />,
      ),
    );
    expect(L.polygon).toHaveBeenCalledWith(
      [outer.map((p) => [p.lat, p.lon]), hole.map((p) => [p.lat, p.lon])],
      expect.objectContaining({ color: '#46614F', interactive: false }),
    );
    expect(L.polygon).toHaveBeenCalledWith(
      storedZone.map((p) => [p.lat, p.lon]),
      expect.objectContaining({ color: '#8262A4', interactive: false }),
    );
    expect(mockMap.fitBounds).toHaveBeenCalledWith(
      outer.map((p) => [p.lat, p.lon]),
      expect.objectContaining({ animate: false }),
    );
    await act(async () =>
      listeners.click({ latlng: { wrap: () => ({ lat: 0.4, lng: 0.4 }) } }),
    );
    expect(onBoundaryChange).toHaveBeenCalledWith([
      ...zone,
      { lat: 0.4, lon: 0.4 },
    ]);
  });

  it('edits an excluded ring and ignores clicks in read-only mode', async () => {
    const hole = [
      { lat: 0.1, lon: 0.1 },
      { lat: 0.1, lon: 0.2 },
    ];
    const onBoundaryChange = jest.fn();
    await act(async () =>
      root.render(
        <MapCanvas
          point={null}
          onSelect={jest.fn()}
          boundary={[]}
          excludedZones={[hole]}
          activeZone={0}
          onBoundaryChange={onBoundaryChange}
        />,
      ),
    );
    expect(L.polyline).toHaveBeenCalledWith(
      hole.map((p) => [p.lat, p.lon]),
      expect.objectContaining({ color: '#B34D38' }),
    );
    await act(async () =>
      listeners.click({ latlng: { wrap: () => ({ lat: 0.2, lng: 0.2 }) } }),
    );
    expect(onBoundaryChange).toHaveBeenCalledWith([
      ...hole,
      { lat: 0.2, lon: 0.2 },
    ]);
    await act(async () =>
      root.render(
        <MapCanvas
          point={null}
          onSelect={jest.fn()}
          boundary={[]}
          excludedZones={[hole]}
          activeZone={0}
          onBoundaryChange={onBoundaryChange}
          readOnly
        />,
      ),
    );
    await act(async () =>
      listeners.click({ latlng: { wrap: () => ({ lat: 0.3, lng: 0.3 }) } }),
    );
    expect(onBoundaryChange).toHaveBeenCalledTimes(1);
  });
});
