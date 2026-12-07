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

type Props = {
  images: string[];
  productName: string;
  style?: StyleProp<ViewStyle>;
};

export function ProductImageCarousel({ images, productName, style }: Props) {
  const scrollRef = useRef<ScrollView>(null);
  const [frameWidth, setFrameWidth] = useState(0);
  const [frameHeight, setFrameHeight] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const wheelLocked = useRef(false);

  const validImages = images.filter((image) => image?.trim());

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
    <View onLayout={handleLayout} style={[carouselStyles.frame, style]}>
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
              accessibilityLabel={`Imatge de ${productName}`}
              resizeMode="cover"
              style={carouselStyles.image}
            />
          </View>
        ))}
      </ScrollView>

      {validImages.length > 1 && (
        <>
          <View style={carouselStyles.counter}>
            <Text style={carouselStyles.counterText}>
              {activeIndex + 1} / {validImages.length}
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Imatge anterior"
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
            accessibilityLabel="Imatge següent"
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

          <View style={carouselStyles.dots}>
            {validImages.map((_, index) => (
              <Pressable
                key={index}
                accessibilityRole="button"
                accessibilityLabel={`Mostra la imatge ${index + 1}`}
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
        </>
      )}
    </View>
  );
}

const carouselStyles = StyleSheet.create({
  frame: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 18,
    backgroundColor: '#EEF3EA',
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
    alignSelf: 'center',
    gap: 2,
    position: 'absolute',
    bottom: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(20, 32, 18, 0.52)',
  },
  dotTarget: {
    minWidth: 18,
    minHeight: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.65)',
  },
  activeDot: {
    width: 17,
    backgroundColor: '#FFFFFF',
  },
  counter: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(20, 32, 18, 0.58)',
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  arrow: {
    position: 'absolute',
    top: '50%',
    width: 36,
    height: 36,
    marginTop: -18,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20, 32, 18, 0.52)',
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
    color: '#FFFFFF',
    fontSize: 27,
    lineHeight: 30,
    fontWeight: '500',
  },
});
