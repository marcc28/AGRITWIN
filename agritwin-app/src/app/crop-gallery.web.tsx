import { useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, ScrollView } from 'react-native';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei/core/OrbitControls';
import type { Mesh } from 'three';
import { botanicalModel } from '@/field-visualization/botanical';
import type { CropKind } from '@/field-visualization/geometry';
import {
  plantProfiles,
  type PlantProfile,
} from '@/field-visualization/botanicalProfiles';

const species: CropKind[] = [
  'olive',
  'onion',
  'apple',
  'orange',
  'lemon',
  'tomato',
  'corn',
  'wheat',
  'lettuce',
  'barley',
  'rice',
  'generic',
];

function Plant({
  kind,
  lod,
  seed,
  wind,
  profile,
}: {
  kind: CropKind;
  lod: number;
  seed: number;
  wind: boolean;
  profile?: PlantProfile;
}) {
  const model = useMemo(
    () => botanicalModel(kind, lod, seed, profile),
    [kind, lod, seed, profile],
  );
  const mesh = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (mesh.current)
      mesh.current.rotation.z = wind
        ? Math.sin(clock.elapsedTime * 1.4) * 0.025
        : 0;
  });
  return (
    <mesh ref={mesh} geometry={model.geometry}>
      <meshStandardMaterial vertexColors side={2} roughness={0.78} />
    </mesh>
  );
}

export default function CropGallery() {
  const [kind, setKind] = useState<CropKind>('tomato');
  const [profile, setProfile] = useState<PlantProfile>();
  const [lod, setLod] = useState(0);
  const [seed, setSeed] = useState(0);
  const [wind, setWind] = useState(false);
  const model = useMemo(
    () => botanicalModel(kind, lod, seed, profile),
    [kind, lod, seed, profile],
  );
  if (!__DEV__) return null;
  const button = (label: string, action: () => void) => (
    <Pressable
      key={label}
      onPress={action}
      style={{ padding: 8, backgroundColor: '#cadabf', borderRadius: 8 }}
    >
      <Text>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: '#e7e8d8', padding: 16, gap: 8 }}>
      <Text>Procedural Crop Gallery</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {species.map((s) =>
          button(s, () => {
            setKind(s);
            setProfile(undefined);
          }),
        )}
      </View>
      <ScrollView
        horizontal
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: 6 }}
      >
        {plantProfiles.map((p) =>
          button(p.id, () => {
            setKind('generic');
            setProfile(p);
          }),
        )}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {[0, 1, 2].map((n) => button(`LOD ${n}`, () => setLod(n)))}
        {button(`Seed ${seed}`, () => setSeed(seed + 1))}
        {button(`Wind ${wind ? 'on' : 'off'}`, () => setWind(!wind))}
      </View>
      <Text>
        {model.generator} · {model.geometry.getAttribute('position').count}{' '}
        vertices · {model.geometry.getAttribute('position').count / 3} triangles
      </Text>
      <View style={{ flex: 1 }}>
        <Canvas camera={{ position: [2, 1.6, 3], fov: 40 }}>
          <color attach="background" args={['#e3e7d8']} />
          <ambientLight intensity={1.2} />
          <directionalLight position={[4, 6, 3]} intensity={2} />
          <Plant
            kind={kind}
            lod={lod}
            seed={seed}
            wind={wind}
            profile={profile}
          />
          <OrbitControls target={[0, 0.7, 0]} />
        </Canvas>
      </View>
    </View>
  );
}
