import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Ionicons } from '@expo/vector-icons';

import { DateField } from '@/components/DateField';
import { FieldError } from '@/components/market/MarketProductFormFields';
import { getProductStyles } from '@/styles/add_product.styles';
import {
  EMPTY_PROMOTION_FORM,
  isPromotionEmpty,
  PROMOTION_TYPES,
  type PromotionFormValues,
} from '@/utils/marketPromotion';

type ProductStyles = ReturnType<typeof getProductStyles>;

type MarketPromotionFieldsProps = Readonly<{
  value: PromotionFormValues;
  onChange: (value: PromotionFormValues) => void;
  error?: string | null;
  disabled?: boolean;
  styles: ProductStyles;
  colors: {
    primary: string;
    border: string;
    text: string;
    surfaceSecondary: string;
    dangerText: string;
  };
}>;

/** Type and dates of the product's only promotion. */
export default function MarketPromotionFields({
  value,
  onChange,
  error,
  disabled = false,
  styles,
  colors,
}: MarketPromotionFieldsProps) {
  const { t } = useTranslation();

  const update = (changes: Partial<PromotionFormValues>) =>
    onChange({ ...value, ...changes });

  return (
    <View testID="promotion-fields" style={{ marginBottom: 18 }}>
      <Text style={styles.quantityTitle}>{t('market.promotion.title')}</Text>
      <Text style={[styles.quantityHint, { marginTop: 0, marginBottom: 12 }]}>
        {t('market.promotion.hint')}
      </Text>

      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          gap: 8,
          marginBottom: 14,
        }}
      >
        {PROMOTION_TYPES.map((type) => {
          const selected = value.type === type;
          return (
            <Pressable
              key={type}
              testID={`promotion-type-${type}`}
              accessibilityRole="button"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => update({ type })}
              style={({ pressed }) => ({
                minHeight: 40,
                minWidth: 64,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 14,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: selected ? colors.primary : colors.border,
                backgroundColor: selected
                  ? colors.primary
                  : colors.surfaceSecondary,
                opacity: pressed || disabled ? 0.7 : 1,
              })}
            >
              <Text
                style={{
                  color: selected ? '#FFFFFF' : colors.text,
                  fontWeight: '700',
                }}
              >
                {t(`market.promotion.types.${type}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.quantityTitle}>{t('market.promotion.startsOn')}</Text>
      <DateField
        value={value.starts_on}
        onChange={(starts_on) => update({ starts_on })}
        placeholder={t('market.promotion.startsOn')}
        disabled={disabled}
      />

      <Text style={[styles.quantityTitle, { marginTop: 12 }]}>
        {t('market.promotion.endsOn')}
      </Text>
      <DateField
        value={value.ends_on}
        onChange={(ends_on) => update({ ends_on })}
        placeholder={t('market.promotion.endsOn')}
        minimumDate={value.starts_on || undefined}
        disabled={disabled}
      />

      {error ? (
        <FieldError message={error} styles={styles} testID="promotion-error" />
      ) : null}

      {isPromotionEmpty(value) ? null : (
        <Pressable
          testID="promotion-remove"
          accessibilityRole="button"
          disabled={disabled}
          onPress={() => onChange(EMPTY_PROMOTION_FORM)}
          style={({ pressed }) => ({
            minHeight: 46,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            padding: 12,
            marginTop: 14,
            borderRadius: 14,
            borderWidth: 1,
            borderColor: colors.dangerText + '45',
            backgroundColor: colors.dangerText + '14',
            opacity: pressed || disabled ? 0.6 : 1,
          })}
        >
          <Ionicons
            name="pricetag-outline"
            size={18}
            color={colors.dangerText}
          />
          <Text style={{ color: colors.dangerText, fontWeight: '700' }}>
            {t('market.promotion.remove')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}
