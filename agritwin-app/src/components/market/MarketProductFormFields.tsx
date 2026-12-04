import React from 'react';
import { Text, TextInput, View } from 'react-native';

import { getProductStyles } from '@/styles/add_product.styles';
import type { MarketProductFormValues } from '@/utils/marketProductForm';

type TextField = 'product' | 'tecnical_name';
type DecimalField = 'price' | 'price_per_kg';

type ProductFieldValues = Pick<
  MarketProductFormValues,
  'product' | 'tecnical_name' | 'price' | 'price_per_kg' | 'left_units'
>;

type ProductLabels = {
  name: string;
  technicalName: string;
  price: string;
  pricePerKg: string;
  units: string;
};

type Props = {
  form: ProductFieldValues;
  labels: ProductLabels;
  styles: ReturnType<typeof getProductStyles>;
  mutedTextColor: string;
  onTextChange: (field: TextField, value: string) => void;
  onDecimalChange: (field: DecimalField, value: string) => void;
  onUnitsChange: (value: string) => void;
};

export default function MarketProductFormFields({
  form,
  labels,
  styles,
  mutedTextColor,
  onTextChange,
  onDecimalChange,
  onUnitsChange,
}: Props) {
  const input = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    options: {
      required?: boolean;
      keyboardType?: 'default' | 'decimal-pad' | 'numeric';
      inputMode?: 'decimal' | 'numeric' | 'text';
      placeholder?: string;
    } = {},
  ) => (
    <View style={styles.fieldContainer}>
      <Text style={styles.quantityTitle}>
        {label}
        {options.required ? ' *' : ''}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={options.placeholder ?? label}
        placeholderTextColor={mutedTextColor}
        keyboardType={options.keyboardType ?? 'default'}
        inputMode={options.inputMode}
        textAlignVertical="center"
        style={styles.input}
      />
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
        },
      )}
      {input(labels.technicalName, form.tecnical_name, (value) =>
        onTextChange('tecnical_name', value),
      )}
      {input(
        labels.price,
        form.price,
        (value) => onDecimalChange('price', value),
        {
          keyboardType: 'decimal-pad',
          inputMode: 'decimal',
          placeholder: '0,00 €',
          required: true,
        },
      )}
      {input(
        labels.pricePerKg,
        form.price_per_kg,
        (value) => onDecimalChange('price_per_kg', value),
        {
          keyboardType: 'decimal-pad',
          inputMode: 'decimal',
          placeholder: '0,00 € / kg',
        },
      )}
      {input(labels.units, form.left_units, onUnitsChange, {
        keyboardType: 'numeric',
        inputMode: 'numeric',
        required: true,
      })}
    </>
  );
}
