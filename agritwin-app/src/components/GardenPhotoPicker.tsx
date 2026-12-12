import {
  Image,
  Pressable,
  Text,
  type StyleProp,
  type ImageStyle,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { gardenPhotoAt } from '../constants/gardenPhotos';

export function GardenPhotoPicker({
  photoData,
  onChange,
  disabled,
  photoStyle,
  onError,
}: Readonly<{
  photoData: string | null;
  onChange: (data: string | null) => void;
  disabled: boolean;
  photoStyle: StyleProp<ImageStyle>;
  onError?: (message: string) => void;
}>) {
  const { t } = useTranslation();
  const extra = (key: string) => t(`settings.fieldExtras.${key}`);
  async function pick(camera: boolean) {
    const permission = camera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      onError?.(extra('photoPermission'));
      return;
    }
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      base64: true,
      quality: 0.7,
      allowsEditing: true,
    };
    const result = camera
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled) return;
    const asset = result.assets[0];
    const mime =
      asset.mimeType ??
      (asset.uri.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(mime) ||
      !asset.base64
    ) {
      onError?.(extra('invalidPhoto'));
      return;
    }
    if (asset.base64.length > 7_000_000) {
      onError?.(extra('largePhoto'));
      return;
    }
    onChange(`data:${mime};base64,${asset.base64}`);
  }
  return (
    <>
      <Image
        source={photoData ? { uri: photoData } : gardenPhotoAt(0)}
        style={photoStyle}
        resizeMode="cover"
      />
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 12,
          marginTop: 12,
        }}
      >
        <Pressable
          style={{
            minHeight: 44,
            padding: 12,
            borderWidth: 1,
            borderRadius: 12,
          }}
          accessibilityRole="button"
          accessibilityLabel={extra('camera')}
          disabled={disabled}
          onPress={() => void pick(true)}
        >
          <Text>{extra('camera')}</Text>
        </Pressable>
        <Pressable
          style={{
            minHeight: 44,
            padding: 12,
            borderWidth: 1,
            borderRadius: 12,
          }}
          accessibilityRole="button"
          accessibilityLabel={extra('gallery')}
          disabled={disabled}
          onPress={() => void pick(false)}
        >
          <Text>{extra('gallery')}</Text>
        </Pressable>
        {photoData ? (
          <Pressable
            style={{
              minHeight: 44,
              padding: 12,
              borderWidth: 1,
              borderRadius: 12,
            }}
            accessibilityRole="button"
            accessibilityLabel={extra('removePhoto')}
            disabled={disabled}
            onPress={() => onChange(null)}
          >
            <Text>{extra('removePhoto')}</Text>
          </Pressable>
        ) : null}
      </View>
    </>
  );
}
