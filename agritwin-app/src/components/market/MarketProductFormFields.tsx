import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import { getProductStyles } from '@/styles/add_product.styles';
import type {
  MarketProductFieldErrors,
  MarketProductFormValues,
} from '@/utils/marketProductForm';

type ProductStyles = ReturnType<typeof getProductStyles>;

/** The message under a wrong field, with a warning icon. */
export function FieldError({
  message,
  styles,
  testID,
}: Readonly<{ message: string; styles: ProductStyles; testID?: string }>) {
  return (
    <View testID={testID} accessibilityRole="alert" style={styles.fieldError}>
      <Ionicons
        name="alert-circle"
        size={16}
        color={styles.fieldErrorText.color}
      />
      <Text style={styles.fieldErrorText}>{message}</Text>
    </View>
  );
}

type TextField = 'product' | 'tecnical_name' | 'description';
type DecimalField = 'price' | 'price_per_kg';

type ProductFieldValues = Pick<
  MarketProductFormValues,
  | 'product'
  | 'tecnical_name'
  | 'description'
  | 'price'
  | 'price_per_kg'
  | 'left_units'
>;

type ProductLabels = {
  name: string;
  technicalName: string;
  description: string;
  /** Shown next to the fields that may stay empty. */
  optional: string;
  price: string;
  pricePerKg: string;
  units: string;
};

type Props = {
  form: ProductFieldValues;
  labels: ProductLabels;
  styles: ProductStyles;
  mutedTextColor: string;
  /** The message of each wrong field, shown under it. */
  errors?: MarketProductFieldErrors;
  onTextChange: (field: TextField, value: string) => void;
  onDecimalChange: (field: DecimalField, value: string) => void;
  onUnitsChange: (value: string) => void;
};

export default function MarketProductFormFields({
  form,
  labels,
  styles,
  mutedTextColor,
  errors = {},
  onTextChange,
  onDecimalChange,
  onUnitsChange,
}: Props) {
  const { t } = useTranslation();
  const input = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    options: {
      required?: boolean;
      error?: string;
      multiline?: boolean;
      testID?: string;
      keyboardType?: 'default' | 'decimal-pad' | 'numeric';
      inputMode?: 'decimal' | 'numeric' | 'text';
      placeholder?: string;
    } = {},
  ) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.quantityTitle}>
        {label}
        {options.required ? ' *' : ` (${labels.optional})`}
      </Text>
      <TextInput
        testID={options.testID}
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={options.placeholder ?? label}
        placeholderTextColor={mutedTextColor}
        keyboardType={options.keyboardType ?? 'default'}
        inputMode={options.inputMode}
        multiline={options.multiline}
        numberOfLines={options.multiline ? 4 : undefined}
        maxLength={options.multiline ? 2000 : undefined}
        textAlignVertical={options.multiline ? 'top' : 'center'}
        style={[
          styles.input,
          options.multiline && styles.multilineInput,
          options.error ? styles.inputError : null,
        ]}
      />
      {options.error ? (
        <FieldError
          message={options.error}
          styles={styles}
          testID={options.testID ? `${options.testID}-error` : undefined}
        />
      ) : null}
    </View>
  );

  return (
    <>
      {input(
        labels.name,
        form.product,
        (value) => onTextChange('product', value),
        {
          required: true,
          error: errors.product,
          testID: 'product-form-name',
        },
      )}
      {input(
        labels.technicalName,
        form.tecnical_name,
        (value) => onTextChange('tecnical_name', value),
        { testID: 'product-form-technical-name' },
      )}
      {input(
        labels.description,
        form.description,
        (value) => onTextChange('description', value),
        { multiline: true, testID: 'product-form-description' },
      )}
      {input(
        labels.price,
        form.price,
        (value) => onDecimalChange('price', value),
        {
          keyboardType: 'decimal-pad',
          inputMode: 'decimal',
          placeholder: t('market.pricePlaceholder'),
          required: true,
          error: errors.price,
          testID: 'product-form-price',
        },
      )}
      {input(
        labels.pricePerKg,
        form.price_per_kg,
        (value) => onDecimalChange('price_per_kg', value),
        {
          keyboardType: 'decimal-pad',
          inputMode: 'decimal',
          placeholder: t('market.pricePerKgPlaceholder'),
          required: true,
          error: errors.price_per_kg,
          testID: 'product-form-price-per-kg',
        },
      )}
      {input(labels.units, form.left_units, onUnitsChange, {
        keyboardType: 'numeric',
        inputMode: 'numeric',
        required: true,
        error: errors.left_units,
        testID: 'product-form-units',
      })}
    </>
  );
}
