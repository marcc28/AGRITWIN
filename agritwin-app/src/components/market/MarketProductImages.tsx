import type { ImagePickerAsset } from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

type Props = {
  existingImages?: string[];
  newImages: ImagePickerAsset[];
  disabled?: boolean;
  title: string;
  addLabel: string;
  onAdd: () => void;
  onDropImages: (images: ImagePickerAsset[]) => void;
  onRemoveExisting?: (url: string) => void;
  onRemoveNew: (index: number) => void;
  colors: {
    primary: string;
    text: string;
    textMuted: string;
    border: string;
    surfaceSecondary: string;
    dangerText: string;
    dangerBackground: string;
  };
};

export default function MarketProductImages({
  existingImages = [],
  newImages,
  disabled = false,
  title,
  addLabel,
  onAdd,
  onDropImages,
  onRemoveExisting,
  onRemoveNew,
  colors,
}: Props) {
  const { t } = useTranslation();
  const dropZoneRef = useRef<any>(null);
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'web') return;

    const node = dropZoneRef.current as unknown as HTMLElement | null;
    if (!node) return;

    const handleDragEnter = (event: DragEvent) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files'))
        return;
      event.preventDefault();
      dragDepth.current += 1;
      setIsDragging(true);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files'))
        return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!Array.from(event.dataTransfer?.types ?? []).includes('Files'))
        return;
      event.preventDefault();
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDragging(false);
    };

    const handleDrop = (event: DragEvent) => {
      const transfer = event.dataTransfer;
      if (!transfer || !Array.from(transfer.types).includes('Files')) return;
      event.preventDefault();
      dragDepth.current = 0;
      setIsDragging(false);

      const extensions: Record<string, string> = {
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        png: 'image/png',
        webp: 'image/webp',
      };
      const images = Array.from(transfer.files)
        .map((file) => {
          const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
          const mimeType = ['image/jpeg', 'image/png', 'image/webp'].includes(
            file.type,
          )
            ? file.type
            : extensions[extension];
          return mimeType
            ? {
                uri: URL.createObjectURL(file),
                width: 0,
                height: 0,
                type: 'image' as const,
                fileName: file.name,
                fileSize: file.size,
                mimeType,
                file,
              }
            : null;
        })
        .filter((asset): asset is NonNullable<typeof asset> => asset !== null);

      if (images.length > 0) onDropImages(images);
    };

    node.addEventListener('dragenter', handleDragEnter);
    node.addEventListener('dragover', handleDragOver);
    node.addEventListener('dragleave', handleDragLeave);
    node.addEventListener('drop', handleDrop);

    return () => {
      node.removeEventListener('dragenter', handleDragEnter);
      node.removeEventListener('dragover', handleDragOver);
      node.removeEventListener('dragleave', handleDragLeave);
      node.removeEventListener('drop', handleDrop);
    };
  }, [onDropImages]);

  return (
    <View
      ref={dropZoneRef}
      testID="market-product-image-dropzone"
      style={[
        styles.section,
        isDragging && {
          borderColor: colors.primary,
          backgroundColor: colors.surfaceSecondary,
        },
      ]}
    >
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>

      {Platform.OS === 'web' ? (
        <Text style={[styles.desktopHint, { color: colors.textMuted }]}>
          {t('market.addProduct.fields.dropPhotos')}
        </Text>
      ) : null}

      {isDragging ? (
        <View style={styles.dropHint} pointerEvents="none">
          <Ionicons name="download-outline" size={18} color={colors.primary} />
          <Text style={[styles.dropHintText, { color: colors.primary }]}>
            {t('market.addProduct.fields.dropPhotosHere')}
          </Text>
        </View>
      ) : null}

      <View style={styles.grid}>
        {existingImages.map((url, index) => (
          <View key={`existing-${url}-${index}`} style={styles.tile}>
            <Image source={{ uri: url }} style={styles.image} />
            {onRemoveExisting ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('market.addProduct.fields.removePhoto', {
                  number: index + 1,
                })}
                disabled={disabled}
                onPress={() => onRemoveExisting(url)}
                style={({ pressed }) => [
                  styles.removeButton,
                  {
                    backgroundColor: colors.dangerBackground,
                    opacity: pressed || disabled ? 0.6 : 1,
                  },
                ]}
              >
                <Ionicons name="close" size={17} color={colors.dangerText} />
              </Pressable>
            ) : null}
          </View>
        ))}

        {newImages.map((asset, index) => (
          <View
            key={`new-${asset.assetId ?? asset.uri}-${index}`}
            style={styles.tile}
          >
            <Image source={{ uri: asset.uri }} style={styles.image} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('market.addProduct.fields.removeNewPhoto', {
                number: index + 1,
              })}
              disabled={disabled}
              onPress={() => onRemoveNew(index)}
              style={({ pressed }) => [
                styles.removeButton,
                {
                  backgroundColor: colors.dangerBackground,
                  opacity: pressed || disabled ? 0.6 : 1,
                },
              ]}
            >
              <Ionicons name="close" size={17} color={colors.dangerText} />
            </Pressable>
          </View>
        ))}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={addLabel}
          disabled={disabled}
          onPress={onAdd}
          style={({ pressed }) => [
            styles.addTile,
            {
              borderColor: colors.primary,
              backgroundColor: colors.surfaceSecondary,
              opacity: pressed || disabled ? 0.6 : 1,
            },
          ]}
        >
          <Ionicons name="add" size={28} color={colors.primary} />
          <Text style={[styles.addText, { color: colors.primary }]}>
            {addLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: 22,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: 16,
    padding: 8,
    marginHorizontal: -8,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 10,
  },
  desktopHint: {
    fontSize: 12,
    marginTop: -5,
    marginBottom: 10,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  dropHint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginBottom: 10,
  },
  dropHintText: {
    fontSize: 13,
    fontWeight: '700',
  },
  tile: {
    width: '30%',
    aspectRatio: 1,
    position: 'relative',
    borderRadius: 13,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
    backgroundColor: '#E8ECE7',
  },
  removeButton: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addTile: {
    width: '30%',
    aspectRatio: 1,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
  },
  addText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
});
