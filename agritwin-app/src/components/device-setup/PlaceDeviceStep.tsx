import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import {
  pointInRing,
  projectPoint,
  unprojectPoint,
  type GeoPoint,
  type LocalPoint,
} from '@/field-visualization/geometry';
import { getField } from '@/services/api';
import { styles } from '@/styles/device-setup.styles';

type Props = Readonly<{
  fieldId: number;
  onConfirm: (point: GeoPoint | null) => void;
}>;

type Outline = {
  origin: GeoPoint;
  ring: LocalPoint[];
  holes: LocalPoint[][];
  minX: number;
  minZ: number;
  width: number;
  depth: number;
};

function outlineOf(boundary: GeoPoint[], excluded: GeoPoint[][]): Outline {
  const origin = {
    lat: boundary.reduce((sum, point) => sum + point.lat, 0) / boundary.length,
    lon: boundary.reduce((sum, point) => sum + point.lon, 0) / boundary.length,
  };
  const ring = boundary.map((point) => projectPoint(point, origin));
  const xs = ring.map((point) => point.x);
  const zs = ring.map((point) => point.z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  return {
    origin,
    ring,
    holes: excluded
      .filter((hole) => hole.length >= 3)
      .map((hole) => hole.map((point) => projectPoint(point, origin))),
    minX,
    minZ,
    width: Math.max(...xs) - minX,
    depth: Math.max(...zs) - minZ,
  };
}

/** Turns a tap on the map into metres on the ground. */
export function tapToGround(
  tapX: number,
  tapY: number,
  viewWidth: number,
  viewHeight: number,
  outline: Pick<Outline, 'minX' | 'minZ' | 'width' | 'depth'>,
): LocalPoint {
  const pad = 5;
  const boxWidth = Math.max(outline.width, 1) + pad * 2;
  const boxHeight = Math.max(outline.depth, 1) + pad * 2;
  const scale = Math.min(viewWidth / boxWidth, viewHeight / boxHeight);
  const offsetX = (viewWidth - boxWidth * scale) / 2;
  const offsetY = (viewHeight - boxHeight * scale) / 2;
  return {
    x: outline.minX + (tapX - offsetX) / scale - pad,
    z: outline.minZ + (tapY - offsetY) / scale - pad,
  };
}

/**
 * Step of "Add device": the field from above, and a tap for where the board is.
 * A home garden without an outline cannot be drawn, so the board is saved
 * without a position.
 */
export function PlaceDeviceStep({ fieldId, onConfirm }: Props) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [homeGarden, setHomeGarden] = useState(false);
  const [outline, setOutline] = useState<Outline | null>(null);
  const [spot, setSpot] = useState<LocalPoint | null>(null);
  const [outside, setOutside] = useState(false);
  const [view, setView] = useState({ width: 0, height: 0 });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(false);
    getField(fieldId)
      .then((field) => {
        if (!active) return;
        const boundary = field.boundary ?? null;
        setHomeGarden(field.field_type === 'home_garden' && !boundary);
        setOutline(
          boundary && boundary.length >= 3
            ? outlineOf(boundary, field.excluded_zones ?? [])
            : null,
        );
      })
      .catch(() => {
        if (active) setFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fieldId, attempt]);

  const polygons = useMemo(() => {
    if (!outline) return null;
    const asText = (ring: LocalPoint[]) =>
      ring
        .map((point) => `${point.x - outline.minX},${point.z - outline.minZ}`)
        .join(' ');
    return { field: asText(outline.ring), holes: outline.holes.map(asText) };
  }, [outline]);

  function onLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setView({ width, height });
  }

  function onTap(event: GestureResponderEvent) {
    if (!outline || view.width < 1 || view.height < 1) return;
    const ground = tapToGround(
      event.nativeEvent.locationX,
      event.nativeEvent.locationY,
      view.width,
      view.height,
      outline,
    );
    const inside =
      pointInRing(ground, outline.ring) &&
      !outline.holes.some((hole) => pointInRing(ground, hole));
    setOutside(!inside);
    setSpot(inside ? ground : null);
  }

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color={Colors.light.primary} />
      </View>
    );
  }
  if (failed) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('addDevice.place.title')}</Text>
        <Text style={styles.cardText}>{t('addDevice.place.loadError')}</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.primaryButton}
          onPress={() => setAttempt((value) => value + 1)}
        >
          <Text style={styles.primaryText}>{t('addDevice.place.retry')}</Text>
        </Pressable>
      </View>
    );
  }
  if (!outline) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('addDevice.place.title')}</Text>
        <Text style={styles.cardText}>
          {t(
            homeGarden
              ? 'addDevice.place.homeGarden'
              : 'addDevice.place.noOutline',
          )}
        </Text>
        <Pressable
          testID="place-continue"
          accessibilityRole="button"
          style={styles.primaryButton}
          onPress={() => onConfirm(null)}
        >
          <Text style={styles.primaryText}>
            {t('addDevice.place.continue')}
          </Text>
        </Pressable>
      </View>
    );
  }

  const stroke = Math.max(outline.width, outline.depth) * 0.006;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t('addDevice.place.title')}</Text>
      <Text style={styles.cardText}>{t('addDevice.place.hint')}</Text>
      <Pressable
        testID="place-map"
        accessibilityRole="button"
        accessibilityLabel={t('addDevice.place.hint')}
        onPress={onTap}
        onLayout={onLayout}
        style={{ height: 260, marginTop: 8 }}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`-5 -5 ${Math.max(outline.width, 1) + 10} ${Math.max(outline.depth, 1) + 10}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <Polygon
            points={polygons?.field}
            fill="#a18a62"
            stroke="#386446"
            strokeWidth={stroke}
          />
          {polygons?.holes.map((points, index) => (
            <Polygon
              key={index}
              points={points}
              fill="#e3e7d8"
              stroke="#bb5f52"
              strokeWidth={stroke * 0.7}
            />
          ))}
          {spot && (
            <Circle
              cx={spot.x - outline.minX}
              cy={spot.z - outline.minZ}
              r={Math.max(outline.width, outline.depth) * 0.025}
              fill="#24312b"
            />
          )}
        </Svg>
      </Pressable>
      {outside ? (
        <Text style={styles.cardText}>{t('addDevice.place.outside')}</Text>
      ) : null}
      <Pressable
        testID="place-confirm"
        accessibilityRole="button"
        disabled={!spot}
        style={[styles.primaryButton, !spot && styles.primaryButtonDisabled]}
        onPress={() => spot && onConfirm(unprojectPoint(spot, outline.origin))}
      >
        <Text style={styles.primaryText}>{t('addDevice.place.confirm')}</Text>
      </Pressable>
    </View>
  );
}
