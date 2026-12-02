
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';

import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { getProductStyles } from '@/styles/product.styles';
import { createMarketProduct } from '@/services/api_market';

type ProductForm = {
  product: string;
  tecnical_name: string;
  price: string;
  price_per_kg: string;
  left_units: string;
  image_url: string;
  is_hidden: boolean;
};

const INITIAL_FORM: ProductForm = {
  product: '',
  tecnical_name: '',
  price: '',
  price_per_kg: '',
  left_units: '0',
  image_url: '',
  is_hidden: false,
};

export default function AddProductScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const { width, height } = useWindowDimensions();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();

  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];

  const styles = getProductStyles(colors, width, height);

  const [form, setForm] = React.useState<ProductForm>(INITIAL_FORM);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const updateField = <K extends keyof ProductForm>(
    field: K,
    value: ProductForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const parseNumber = (value: string) => {
    return Number(value.replace(',', '.'));
  };

  const validateForm = () => {
    if (!form.product.trim()) {
      return t('market.addProduct.errors.nameRequired');
    }

    const price = parseNumber(form.price);

    if (!form.price.trim() || !Number.isFinite(price) || price < 0) {
      return t('market.addProduct.errors.invalidPrice');
    }

    if (form.price_per_kg.trim()) {
      const pricePerKg = parseNumber(form.price_per_kg);

      if (!Number.isFinite(pricePerKg) || pricePerKg < 0) {
        return t('market.addProduct.errors.invalidPricePerKg');
      }
    }

    const units = Number(form.left_units);

    if (
      !form.left_units.trim() ||
      !Number.isInteger(units) ||
      units < 0
    ) {
      return t('market.addProduct.errors.invalidUnits');
    }

    if (form.image_url.trim()) {
      try {
        const url = new URL(form.image_url.trim());

        if (!['http:', 'https:'].includes(url.protocol)) {
          return t('market.addProduct.errors.invalidImageUrl');
        }
      } catch {
        return t('market.addProduct.errors.invalidImageUrl');
      }
    }

    return null;
  };

  const handleSave = async () => {
    if (saving) return;

    setError(null);

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      await createMarketProduct({
        product: form.product.trim(),
        tecnical_name: form.tecnical_name.trim() || null,
        price: parseNumber(form.price),
        price_per_kg: form.price_per_kg.trim()
          ? parseNumber(form.price_per_kg)
          : null,
        left_units: Number(form.left_units),
        image_url: form.image_url.trim() || null,
        is_hidden: form.is_hidden,
      });

      Alert.alert(
        t('market.addProduct.successTitle'),
        t('market.addProduct.successMessage'),
        [
          {
            text: t('common.ok'),
            onPress: () => router.replace('/app/market'),
          },
        ],
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : t('market.addProduct.errors.saveFailed'),
      );
    } finally {
      setSaving(false);
    }
  };

  const renderInput = (
    label: string,
    value: string,
    onChangeText: (value: string) => void,
    options?: {
      placeholder?: string;
      keyboardType?: 'default' | 'decimal-pad' | 'number-pad' | 'url';
      multiline?: boolean;
      required?: boolean;
    },
  ) => (
    <View style={{ marginBottom: 17 }}>
      <Text style={styles.quantityTitle}>
        {label}
        {options?.required ? ' *' : ''}
      </Text>

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={options?.placeholder ?? label}
        placeholderTextColor={colors.textMuted}
        keyboardType={options?.keyboardType ?? 'default'}
        multiline={options?.multiline}
        textAlignVertical={options?.multiline ? 'top' : 'center'}
        style={[
          styles.quantityValueContainer,
          {
            width: '100%',
            height: options?.multiline ? 100 : 52,
            justifyContent: 'flex-start',
            color: colors.text,
            fontSize: 15,
            paddingHorizontal: 14,
            paddingVertical: 12,
            borderRadius: 13,
          },
        ]}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={{ flex: 1 }}>
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: 16,
              paddingBottom: Math.max(insets.bottom, 24) + 30,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.card}>
            <View style={styles.decoration}>
              <View style={styles.decorCircleLarge} />
              <View style={styles.decorCircleSmall} />
              <View style={styles.decorCircleTiny} />
            </View>

            <View style={styles.topLine} />

            <View style={styles.header}>
              <Text style={styles.eyebrow}>
                AGRITWIN · MARKET
              </Text>

              <Text style={styles.title}>
                {t('market.addProduct.title')}
              </Text>

              <Text style={styles.description}>
                {t('market.addProduct.subtitle')}
              </Text>
            </View>

            <View style={{ marginTop: 28 }}>
              {renderInput(
                t('market.addProduct.fields.name'),
                form.product,
                (value) => updateField('product', value),
                { required: true },
              )}

              {renderInput(
                t('market.addProduct.fields.technicalName'),
                form.tecnical_name,
                (value) => updateField('tecnical_name', value),
              )}

              {renderInput(
                t('market.addProduct.fields.price'),
                form.price,
                (value) => updateField('price', value),
                {
                  keyboardType: 'decimal-pad',
                  placeholder: '0,00 €',
                  required: true,
                },
              )}

              {renderInput(
                t('market.addProduct.fields.pricePerKg'),
                form.price_per_kg,
                (value) => updateField('price_per_kg', value),
                {
                  keyboardType: 'decimal-pad',
                  placeholder: '0,00 € / kg',
                },
              )}

              {renderInput(
                t('market.addProduct.fields.units'),
                form.left_units,
                (value) => updateField('left_units', value),
                {
                  keyboardType: 'number-pad',
                  required: true,
                },
              )}

              {renderInput(
                t('market.addProduct.fields.imageUrl'),
                form.image_url,
                (value) => updateField('image_url', value),
                {
                  keyboardType: 'url',
                  placeholder: 'https://...',
                },
              )}

              <View style={styles.separator} />

              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  marginBottom: 22,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.quantityTitle}>
                    {t('market.addProduct.fields.hidden')}
                  </Text>

                  <Text style={styles.quantityHint}>
                    {t('market.addProduct.fields.hiddenDescription')}
                  </Text>
                </View>

                <Switch
                  value={form.is_hidden}
                  onValueChange={(value) =>
                    updateField('is_hidden', value)
                  }
                  trackColor={{
                    false: colors.border,
                    true: colors.primary,
                  }}
                  thumbColor="#FFFFFF"
                />
              </View>

              {error ? (
                <View
                  style={{
                    backgroundColor: colors.dangerBackground,
                    borderColor: colors.dangerText,
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 13,
                    marginBottom: 18,
                  }}
                >
                  <Text
                    style={{
                      color: colors.dangerText,
                      fontSize: 13,
                    }}
                  >
                    {error}
                  </Text>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => void handleSave()}
                style={({ pressed }) => [
                  styles.basketButton,
                  {
                    opacity: pressed || saving ? 0.65 : 1,
                  },
                ]}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.basketButtonText}>
                    + {t('market.addProduct.save')}
                  </Text>
                )}
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => router.back()}
                style={({ pressed }) => [
                  styles.backButton,
                  {
                    opacity: pressed ? 0.65 : 1,
                    marginTop: 12,
                  },
                ]}
              >
                <Text style={styles.backButtonText}>
                  {t('common.cancel')}
                </Text>
              </Pressable>

              <Text style={styles.footerText}>
                {t('market.addProduct.requiredFields')}
              </Text>
            </View>
          </View>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  );
}
