import { useEffect, useState } from 'react';
import { Image, type ImageStyle, type StyleProp } from 'react-native';

import { gardenPhotoAt } from '../constants/gardenPhotos';
import { getField } from '../services/api';
import {
  getFieldPhotoIndex,
  subscribeFieldPhotos,
} from '../services/fieldPhoto';

type Props = Readonly<{
  fieldId: number;
  style?: StyleProp<ImageStyle>;
}>;

export function FieldPhoto({ fieldId, style }: Props) {
  const [photoData, setPhotoData] = useState<string | null>(null);

  useEffect(() => {
    let live = true;

    async function load() {
      try {
        const field = await getField(fieldId);
        if (live) setPhotoData(field.photo_data ?? null);
      } catch {
        /* Keep the shared default while offline. */
      }
    }

    void load();
    return () => {
      live = false;
    };
  }, [fieldId]);

  return (
    <Image
      source={photoData ? { uri: photoData } : gardenPhotoAt(0)}
      style={style}
      resizeMode="cover"
    />
  );
}
