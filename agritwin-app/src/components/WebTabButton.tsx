import {
  Image,
  Pressable,
  Text,
  View,
  StyleSheet,
  useColorScheme,
  useWindowDimensions,
  type ImageSourcePropType,
} from 'react-native';
import { usePathname } from 'expo-router';
import { type TabTriggerSlotProps } from 'expo-router/ui';

import { Colors } from '@/constants/theme';

/** A tab of the web tab bar (icon and label). */
export default function WebTabButton({
  name,
  label,
  icon,
  basePath = '/app',
  isFocused,
  ...props
}: TabTriggerSlotProps & {
  name: string;
  label: string;
  icon: ImageSourcePropType;
  /** The route group of the tab, e.g. `/app` or `/provider`. */
  basePath?: string;
}) {
  const scheme = useColorScheme();
  const { width, height } = useWindowDimensions();
  const compactLandscape = width > height && height < 600;
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const pathname = usePathname();
  const active =
    Boolean(isFocused) || pathname.startsWith(`${basePath}/${name}`);
  const tint = active ? colors.primaryDark : colors.textMuted;

  return (
    <Pressable
      {...props}
      style={({ pressed }) => [styles.tab, pressed ? styles.tabPressed : null]}
    >
      <View
        style={[
          styles.iconWrap,
          active
            ? {
                backgroundColor: colors.successBackground,
                borderColor: colors.successBorder,
              }
            : null,
          compactLandscape ? styles.iconWrapCompact : null,
        ]}
      >
        <Image
          source={icon}
          style={[
            styles.icon,
            compactLandscape ? styles.iconCompact : null,
            { tintColor: tint },
          ]}
        />
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.label,
          compactLandscape ? styles.labelCompact : null,
          {
            color: tint,
            fontWeight: active ? '800' : '500',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tab: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  tabPressed: {
    opacity: 0.75,
  },
  iconWrap: {
    width: 48,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  iconWrapCompact: {
    width: 40,
    height: 26,
  },
  icon: {
    width: 22,
    height: 22,
  },
  iconCompact: {
    width: 19,
    height: 19,
  },
  label: {
    fontSize: 11,
  },
  labelCompact: {
    fontSize: 10,
  },
});
