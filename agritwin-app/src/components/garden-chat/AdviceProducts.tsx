import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { Colors } from '@/constants/theme';
import type { GardenAdvice } from '@/services/api_waterQuestion';
import { adviceStyles as styles } from '@/styles/garden-chat.styles';

function formatPrice(price: number, language?: string) {
  try {
    return new Intl.NumberFormat(language, {
      style: 'currency',
      currency: 'EUR',
    }).format(price);
  } catch {
    return `${price.toFixed(2)} €`;
  }
}

/**
 * Products of our market that fit a garden advice. Pressing one opens its
 * page in the market.
 */
export default function AdviceProducts({ advice }: { advice: GardenAdvice }) {
  const { t, i18n } = useTranslation();
  if (advice.products.length === 0) return null;
  const language = i18n?.resolvedLanguage ?? i18n?.language;

  return (
    <View testID="advice-products" style={styles.products}>
      <Text style={styles.productsTitle}>
        {t(
          advice.suggested_product_id
            ? 'gardenChat.advice.suggested'
            : 'gardenChat.advice.found',
        )}
      </Text>
      {advice.products.map((product) => (
        <Pressable
          key={product.id}
          testID={`advice-product-${product.id}`}
          accessibilityRole="button"
          accessibilityLabel={t('gardenChat.advice.open', {
            name: product.name,
          })}
          onPress={() =>
            router.push({
              pathname: '/product/[id]',
              params: { id: product.id },
            })
          }
          style={({ pressed }) => [
            styles.product,
            pressed && styles.productPressed,
          ]}
        >
          {product.image_url ? (
            <Image
              source={{ uri: product.image_url }}
              style={styles.productImage}
              accessibilityIgnoresInvertColors
            />
          ) : (
            <View style={[styles.productImage, styles.productNoImage]}>
              <Ionicons
                name="leaf-outline"
                size={22}
                color={Colors.light.primaryDark}
              />
            </View>
          )}
          <View style={styles.productText}>
            <Text style={styles.productName} numberOfLines={2}>
              {product.name}
            </Text>
            <Text style={styles.productPrice}>
              {formatPrice(product.price, language)}
            </Text>
          </View>
          <Ionicons
            name="chevron-forward"
            size={18}
            color={Colors.light.textSecondary}
          />
        </Pressable>
      ))}
    </View>
  );
}
