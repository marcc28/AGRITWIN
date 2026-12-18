import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Colors } from '../../constants/theme';
import { getProductStyles } from '../../styles/product.styles';

const styles = getProductStyles(Colors.light);

type Props = {
  quantity: number;
  available: number;
  outOfStock: boolean;
  onChange: React.Dispatch<React.SetStateAction<number>>;
};

export default function ProductQuantity({
  quantity,
  available,
  outOfStock,
  onChange,
}: Props) {
  const { t } = useTranslation();
  const cannotDecrease = quantity <= 1;
  const cannotIncrease = quantity >= available || outOfStock;

  return (
    <View style={styles.quantityPanel}>
      <View style={styles.quantityHeader}>
        <View>
          <Text style={styles.quantityTitle}>
            {t('market.productDisplay.quantity')}
          </Text>
          <Text style={styles.quantityHint}>
            {t('market.productDisplay.quantityHint')}
          </Text>
        </View>

        <Text style={styles.quantityUnit}>kg</Text>
      </View>

      <View style={styles.quantityRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('market.productDisplay.decrease')}
          style={[
            styles.quantityButton,
            cannotDecrease && styles.disabledButton,
          ]}
          disabled={cannotDecrease}
          onPress={() => onChange((current) => Math.max(1, current - 1))}
        >
          <Text style={styles.quantityButtonText}>−</Text>
        </Pressable>

        <View style={styles.quantityValueContainer}>
          <Text style={styles.quantityValue}>{quantity}</Text>
          <Text style={styles.quantityValueUnit}>kg</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('market.productDisplay.increase')}
          style={[
            styles.quantityButton,
            cannotIncrease && styles.disabledButton,
          ]}
          disabled={cannotIncrease}
          onPress={() =>
            onChange((current) => Math.min(available, current + 1))
          }
        >
          <Text style={styles.quantityButtonText}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}
