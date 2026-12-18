import React from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Colors } from '../../constants/theme';
import { getProductStyles } from '../../styles/product.styles';

const styles = getProductStyles(Colors.light);

type Props = {
  unitPrice: number;
  available: number;
  outOfStock: boolean;
};

function formatPrice(value: number) {
  return `${value.toFixed(2).replace('.', ',')} €`;
}

export default function ProductPrice({
  unitPrice,
  available,
  outOfStock,
}: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.priceSection}>
      <View style={styles.priceInfo}>
        <Text style={styles.priceLabel}>
          {t('market.productDisplay.price')}
        </Text>
        <Text style={styles.price}>{formatPrice(unitPrice)}</Text>
        <Text style={styles.priceUnit}>{t('market.productDisplay.perKg')}</Text>
      </View>

      <View style={[styles.stockBadge, outOfStock && styles.stockBadgeEmpty]}>
        <View style={[styles.stockDot, outOfStock && styles.stockDotEmpty]} />

        <Text style={styles.stockText}>
          {outOfStock
            ? t('market.productDisplay.outOfStock')
            : t('market.productDisplay.available', { count: available })}
        </Text>
      </View>
    </View>
  );
}
