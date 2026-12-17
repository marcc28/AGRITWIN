import React, { useRef, useState } from 'react';
import {
  View,
  Image,
  ScrollView,
  StyleSheet,
  Pressable,
  Text,
  Platform,
  LayoutChangeEvent,
  StyleProp,
  ViewStyle,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useTranslation } from 'react-i18next';

type Props = {
  images: string[];
  productName: string;
  style?: StyleProp<ViewStyle>;
};

export function ProductImageCarousel({ images, productName, style }: Props) {
  const { t } = useTranslation();
  const scrollRef = useRef<ScrollView>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const wheelLocked = useRef(false);

  const validImages = images.filter((image) => image?.trim());
  const imageSignature = validImages.join('\u0000');

  React.useEffect(() => {
    setActiveIndex(0);
    scrollRef.current?.scrollTo({ x: 0, animated: false });
  }, [imageSignature]);

  if (validImages.length === 0) return null;

  const handleLayout = (event: LayoutChangeEvent) => {
    const nextWidth = Math.round(event.nativeEvent.layout.width);
    const nextHeight = Math.round(event.nativeEvent.layout.height);
    if (nextWidth > 0 && nextWidth !== frameWidth) {
      setFrameWidth(nextWidth);
    }
    if (nextHeight > 0 && nextHeight !== frameHeight) {
      setFrameHeight(nextHeight);
    }
  };

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offset = event.nativeEvent.contentOffset.x;
    const index = frameWidth ? Math.round(offset / frameWidth) : 0;
    const nextIndex = Math.max(0, Math.min(index, validImages.length - 1));
    setActiveIndex(nextIndex);
  };

  const goToImage = (index: number) => {
    const nextIndex = Math.max(0, Math.min(index, validImages.length - 1));
    scrollRef.current?.scrollTo({ x: nextIndex * frameWidth, animated: true });
    setActiveIndex(nextIndex);
  };

  const handleWheel = (event: React.WheelEvent) => {
    const direction =
      Math.abs(event.deltaX) > Math.abs(event.deltaY)
        ? Math.sign(event.deltaX)
        : Math.sign(event.deltaY);
    if (direction === 0 || wheelLocked.current) return;

    const nextIndex = Math.max(
      0,
      Math.min(activeIndex + direction, validImages.length - 1),
    );
    if (nextIndex === activeIndex) return;

    event.preventDefault();
    event.stopPropagation();
    wheelLocked.current = true;
    goToImage(nextIndex);
    setTimeout(() => {
      wheelLocked.current = false;
    }, 420);
  };

  // react-native-web supports onWheel; native ScrollView props do not expose it.
  const webWheelProps =
    Platform.OS === 'web' ? ({ onWheel: handleWheel } as any) : {};

  return (
    <View style={[carouselStyles.container, style]}>
      <View onLayout={handleLayout} style={carouselStyles.frame}>
        <ScrollView
          ref={scrollRef}
          style={StyleSheet.absoluteFill}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          showsHorizontalScrollIndicator={false}
          decelerationRate="fast"
          contentContainerStyle={carouselStyles.track}
          {...webWheelProps}
          onScroll={handleScroll}
          onMomentumScrollEnd={handleScroll}
          scrollEventThrottle={16}
        >
          {validImages.map((uri, index) => (
            <View
              key={`${uri}-${index}`}
              style={{
                width: frameWidth || '100%',
                height: frameHeight || '100%',
              }}
            >
              <Image
                source={{ uri }}
                accessibilityLabel={t('market.photos.image', {
                  index: index + 1,
                  name: productName,
                })}
                resizeMode="contain"
                style={carouselStyles.image}
              />
            </View>
          ))}
        </ScrollView>

        {Platform.OS === 'web' && validImages.length > 1 && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('market.photos.previous')}
              onPress={() => goToImage(activeIndex - 1)}
              disabled={activeIndex === 0}
              style={[
                carouselStyles.arrow,
                carouselStyles.previousArrow,
                activeIndex === 0 && carouselStyles.disabledArrow,
              ]}
            >
              <Text style={carouselStyles.arrowText}>‹</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('market.photos.next')}
              onPress={() => goToImage(activeIndex + 1)}
              disabled={activeIndex === validImages.length - 1}
              style={[
                carouselStyles.arrow,
                carouselStyles.nextArrow,
                activeIndex === validImages.length - 1 &&
                  carouselStyles.disabledArrow,
              ]}
            >
              <Text style={carouselStyles.arrowText}>›</Text>
            </Pressable>
          </>
        )}
      </View>

      {validImages.length > 1 && (
        <View style={carouselStyles.dots} accessibilityRole="tablist">
          {validImages.map((_, index) => (
            <Pressable
              key={index}
              accessibilityRole="tab"
              accessibilityLabel={t('market.photos.show', {
                index: index + 1,
              })}
              accessibilityState={{ selected: activeIndex === index }}
              onPress={() => goToImage(index)}
              style={carouselStyles.dotTarget}
            >
              <View
                style={[
                  carouselStyles.dot,
                  activeIndex === index && carouselStyles.activeDot,
                ]}
              />
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

const carouselStyles = StyleSheet.create({
  container: {
    width: '100%',
  },
  frame: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 14,
    backgroundColor: '#FAFAF7',
  },
  track: {
    flexGrow: 1,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingTop: 5,
  },
  dotTarget: {
    minWidth: 20,
    minHeight: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#CFD2CE',
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#202521',
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    width: 38,
    height: 38,
    marginTop: -19,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(32, 37, 33, 0.08)',
    elevation: 2,
  },
  previousArrow: {
    left: 12,
  },
  nextArrow: {
    right: 12,
  },
  disabledArrow: {
    opacity: 0.42,
  },
  arrowText: {
    color: '#202521',
    fontSize: 27,
    lineHeight: 30,
    fontWeight: '500',
  },
});
