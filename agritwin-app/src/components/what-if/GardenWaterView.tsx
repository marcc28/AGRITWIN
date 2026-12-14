import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, {
  Circle,
  Ellipse,
  G,
  Line,
  Polygon,
  Rect,
  Text as SvgText,
} from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import {
  buildGardenScene,
  type SceneItem,
  type ScenePlant,
} from '../../utils/gardenIsometric';
import {
  projectGarden,
  type GardenZoneShape,
  type GeoPoint,
} from '../../utils/gardenProjection';
import {
  formatNumber,
  moistureColor,
  STRESS_COLOR,
  type ZoneStates,
} from '../../utils/waterSimulation';
import { styles } from '../../styles/what-if.styles';

type Props = {
  border: GeoPoint[] | null | undefined;
  zones: GardenZoneShape[];
  /** State of each zone on the day picked on the slider. */
  states: ZoneStates;
  selectedZoneId?: number | null;
  onZonePress?: (zoneId: number) => void;
};

const STEM_COLOR = '#3E6B2E';
const LABEL_COLOR = '#29332C';

function Plant({ plant }: { plant: ScenePlant }) {
  // A plant short of water is shorter and its leaves bend down.
  const bend = plant.stressed ? 12 : 0;
  const top = plant.y - plant.height;
  const leftLeaf = { x: plant.x - 13, y: plant.y - plant.height * 0.5 + bend };
  const rightLeaf = { x: plant.x + 13, y: plant.y - plant.height * 0.7 + bend };
  return (
    <G testID={plant.key}>
      <Line
        x1={plant.x}
        y1={plant.y}
        x2={plant.x + bend / 2}
        y2={top}
        stroke={STEM_COLOR}
        strokeWidth={5}
      />
      <Ellipse
        cx={leftLeaf.x}
        cy={leftLeaf.y}
        rx={15}
        ry={7}
        fill={plant.leafColor}
        rotation={plant.stressed ? 35 : -25}
        origin={`${leftLeaf.x}, ${leftLeaf.y}`}
      />
      <Ellipse
        cx={rightLeaf.x}
        cy={rightLeaf.y}
        rx={15}
        ry={7}
        fill={plant.leafColor}
        rotation={plant.stressed ? -35 : 25}
        origin={`${rightLeaf.x}, ${rightLeaf.y}`}
      />
      <Circle cx={plant.x + bend / 2} cy={top} r={8} fill={plant.headColor} />
    </G>
  );
}

function SceneShape({
  item,
  onZonePress,
}: {
  item: SceneItem;
  onZonePress?: (zoneId: number) => void;
}) {
  if (item.kind === 'plant') {
    return <Plant plant={item} />;
  }
  if (item.kind === 'label') {
    return (
      <G testID={item.key}>
        <Rect
          x={item.x - 48}
          y={item.y - 28}
          width={96}
          height={42}
          rx={10}
          fill={item.stressed ? STRESS_COLOR : LABEL_COLOR}
          opacity={0.88}
        />
        <SvgText
          x={item.x}
          y={item.y + 2}
          fontSize={26}
          fontWeight="bold"
          fill="#FFFFFF"
          textAnchor="middle"
        >
          {item.text}
        </SvgText>
      </G>
    );
  }
  const zoneId = item.zoneId;
  return (
    <Polygon
      testID={item.key}
      points={item.points}
      fill={item.fill}
      stroke={item.stroke}
      strokeWidth={item.strokeWidth}
      onPress={
        zoneId != null && onZonePress ? () => onZonePress(zoneId) : undefined
      }
    />
  );
}

/**
 * 3D-looking (isometric) view of the garden for one simulated day: each zone is a
 * raised bed coloured by its soil moisture, with plants that turn yellow and droop
 * when it is short of water. A true 3D view can read the same `states`.
 */
export function GardenWaterView({
  border,
  zones,
  states,
  selectedZoneId,
  onZonePress,
}: Props) {
  const { t } = useTranslation();
  const projection = useMemo(
    () => projectGarden(border, zones),
    [border, zones],
  );
  const scene = useMemo(
    () => buildGardenScene(projection, states, selectedZoneId),
    [projection, states, selectedZoneId],
  );
  const unplaced = projection.unplaced.filter((zone) => states[zone.id]);

  if (!projection.border && projection.zones.length === 0) {
    return (
      <Text style={styles.mutedText} testID="garden-water-view-empty">
        {t('whatIf.view.noOutline')}
      </Text>
    );
  }

  const stressed = Object.values(states).filter((state) => state.waterStress);

  return (
    <View>
      <Svg
        width="100%"
        style={{ aspectRatio: scene.width / scene.height }}
        viewBox={scene.viewBox}
        accessibilityLabel={t('whatIf.view.label', {
          zones: projection.zones.length,
          stressed: stressed.length,
        })}
        testID="garden-water-view"
      >
        {scene.items.map((item) => (
          <SceneShape key={item.key} item={item} onZonePress={onZonePress} />
        ))}
      </Svg>

      <View style={styles.legendRow}>
        <View
          style={[styles.legendSwatch, { backgroundColor: moistureColor(0) }]}
        />
        <Text style={styles.legendText}>{t('whatIf.view.dry')}</Text>
        <View
          style={[styles.legendSwatch, { backgroundColor: moistureColor(100) }]}
        />
        <Text style={styles.legendText}>{t('whatIf.view.wet')}</Text>
        <View style={[styles.legendSwatch, styles.legendStress]} />
        <Text style={styles.legendText}>{t('whatIf.view.stress')}</Text>
      </View>

      {unplaced.length > 0 ? (
        <View style={styles.unplacedBox} testID="garden-water-view-unplaced">
          <Text style={styles.mutedText}>{t('whatIf.view.unplaced')}</Text>
          {unplaced.map((zone) => {
            const state = states[zone.id];
            return (
              <Pressable
                key={zone.id}
                onPress={onZonePress ? () => onZonePress(zone.id) : undefined}
                style={styles.unplacedRow}
              >
                <View
                  style={[
                    styles.legendSwatch,
                    {
                      backgroundColor: moistureColor(state.soilMoisturePercent),
                    },
                    state.waterStress ? styles.legendStress : null,
                  ]}
                />
                <Text style={styles.legendText}>
                  {`${zone.name}: ${formatNumber(state.soilMoisturePercent)}%`}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
