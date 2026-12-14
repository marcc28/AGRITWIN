import { Text, View } from 'react-native';
import Svg, { Polygon } from 'react-native-svg';

import type { FieldSceneData, LocalPoint } from './geometry';

export default function FieldFallback({
  field,
  message,
}: {
  field: FieldSceneData;
  message: string;
}) {
  const all = field.boundary;
  const minX = Math.min(...all.map((p) => p.x));
  const minZ = Math.min(...all.map((p) => p.z));
  const width = Math.max(field.width, 1);
  const depth = Math.max(field.depth, 1);
  const points = (ring: LocalPoint[]) =>
    ring.map((p) => `${p.x - minX},${p.z - minZ}`).join(' ');
  return (
    <View style={{ flex: 1, padding: 8 }}>
      <Text style={{ color: '#596b5f', marginBottom: 8 }}>{message}</Text>
      <Svg
        width="100%"
        height="85%"
        viewBox={`-5 -5 ${width + 10} ${depth + 10}`}
        preserveAspectRatio="xMidYMid meet"
      >
        <Polygon
          points={points(field.boundary)}
          fill="#a18a62"
          stroke="#386446"
          strokeWidth={Math.max(width, depth) * 0.006}
        />
        {field.zones.map((zone) => (
          <Polygon
            key={zone.id}
            points={points(zone.ring)}
            fill={zone.status === 'planted' ? '#86a974' : '#aaa992'}
            stroke="#547654"
            strokeWidth={Math.max(width, depth) * 0.003}
          />
        ))}
        {field.excluded.map((ring, index) => (
          <Polygon
            key={index}
            points={points(ring)}
            fill="#e3e7d8"
            stroke="#bb5f52"
            strokeWidth={Math.max(width, depth) * 0.004}
          />
        ))}
      </Svg>
    </View>
  );
}
