import React from 'react';
import { Image, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { MarketProduct } from '@/services/api_market';
import { Colors } from '../../constants/theme';
import { getProductStyles } from '../../styles/product.styles';

const styles = getProductStyles(Colors.light);

type Props = {
  product: MarketProduct;
};

export default function ProductHeader({ product }: Props) {
  const { t } = useTranslation();
  return (
    <>
      {product.image_url ? (
        <Image
          source={{ uri: product.image_url }}
          accessibilityLabel={t('market.productDisplay.image', {
            name: product.product,
          })}
          resizeMode="cover"
          style={styles.productImage}
        />
      ) : null}

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('market.brandEyebrow')}</Text>
        <Text style={styles.title}>{product.product}</Text>
        <Text style={styles.description}>{product.tecnical_name}</Text>
      </View>
    </>
  );
}
