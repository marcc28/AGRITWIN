import React from 'react';

import {
  ActivityIndicator,
  Image,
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
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import CustomAlert from '@/components/Alert';

import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { getProductStyles } from '@/styles/add_product.styles';
import { createMarketProduct } from '@/services/api_market';

type ProductForm = {
  product: string;
  tecnical_name: string;
  price: string;
  price_per_kg: string;
  left_units: string;
  is_hidden: boolean;
};

const INITIAL_FORM: ProductForm = {
  product: '',
  tecnical_name: '',
  price: '',
  price_per_kg: '',
  left_units: '0',
  is_hidden: true,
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

  const [alertMessage, setAlertMessage] = React.useState<string | null>(null);
  const [alertTitle, setAlertTitle] = React.useState<string | undefined>();
  const [alertVariant, setAlertVariant] = React.useState<
    'danger' | 'success' | 'warning' | 'info'
  >('info');

  const [selectedImage, setSelectedImage] =
    React.useState<ImagePicker.ImagePickerAsset | null>(null);

  const updateField = <K extends keyof ProductForm>(
    field: K,
    value: ProductForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };
  const handleIntegerInput = (value: string) => {
    if (/^\d*$/.test(value)) {
      updateField('left_units', value);
    }
  };
  const handleFloatInput = (field: 'price' | 'price_per_kg', value: string) => {
    // Accepta números i un únic separador decimal.
    const normalized = value.replace(',', '.');

    if (/^\d*\.?\d*$/.test(normalized)) {
      updateField(field, normalized);
    }
  };

  const pickImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        setAlertTitle('Permís necessari');
        setAlertVariant('warning');
        setAlertMessage(
          'Cal permetre l’accés a la galeria per seleccionar una imatge.',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 3],
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedImage(result.assets[0]);
      }
    } catch {
      setAlertTitle('Error');
      setAlertVariant('danger');
      setAlertMessage('No s’ha pogut obrir la galeria d’imatges.');
    }
  };

  const parseNumber = (value: string) => {
    return Number(value.replace(',', '.'));
  };

  const validateForm = () => {
    if (!form.product.trim()) {
      return t('market.addProduct.errors.nameRequired');
    }

    const price = parseNumber(form.price);

    if (!form.price.trim() || !Number.isFinite(price) || price <= 0) {
      return t('market.addProduct.errors.invalidPrice');
    }

    if (form.price_per_kg.trim()) {
      const pricePerKg = parseNumber(form.price_per_kg);

      if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) {
        return t('market.addProduct.errors.invalidPricePerKg');
      }
    }

    const units = Number(form.left_units);

    if (!form.left_units.trim() || !Number.isInteger(units) || units < 0) {
      return t('market.addProduct.errors.invalidUnits');
    }

    return null;
  };

  const handleSave = async () => {
    if (saving) return;

    setAlertMessage(null);

    const validationError = validateForm();

    if (validationError) {
      setAlertTitle(t('market.addProduct.errors.validationTitle'));
      setAlertVariant('danger');
      setAlertMessage(validationError);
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
        is_hidden: form.is_hidden,
        image: selectedImage,
      });

      setAlertTitle(t('market.addProduct.successTitle'));
      setAlertVariant('success');
      setAlertMessage(t('market.addProduct.successMessage'));

      setTimeout(() => {
        router.replace('/market/product_manager');
      }, 1800);
    } catch (err) {
      setAlertTitle('Error');
      setAlertVariant('danger');
      setAlertMessage(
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
      keyboardType?:
        'default' | 'decimal-pad' | 'number-pad' | 'numeric' | 'url';
      inputMode?: 'decimal' | 'numeric' | 'text';
      multiline?: boolean;
      required?: boolean;
    },
  ) => (
    <View style={styles.fieldContainer}>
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
        inputMode={options?.inputMode}
        multiline={options?.multiline}
        textAlignVertical={options?.multiline ? 'top' : 'center'}
        style={[styles.input, options?.multiline && styles.multilineInput]}
      />
    </View>
  );
  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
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

          <View style={styles.heroRow}>
            <View style={styles.topLine} />
            <View style={styles.heroIcon}>
              <Ionicons name="leaf-outline" size={21} color={colors.primary} />
            </View>
          </View>

          <View style={styles.header}>
            <Text style={styles.eyebrow}>AGRITWIN · MARKET</Text>

            <Text style={styles.title}>{t('market.addProduct.title')}</Text>

            <Text style={styles.description}>
              {t('market.addProduct.subtitle')}
            </Text>
          </View>

          {alertMessage && (
            <CustomAlert variant={alertVariant} title={alertTitle}>
              {alertMessage}
            </CustomAlert>
          )}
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
            (value) => handleFloatInput('price', value),
            {
              keyboardType: 'decimal-pad',
              inputMode: 'decimal',
              placeholder: '0,00 €',
              required: true,
            },
          )}
          {renderInput(
            t('market.addProduct.fields.pricePerKg'),
            form.price_per_kg,
            (value) => handleFloatInput('price_per_kg', value),
            {
              keyboardType: 'decimal-pad',
              inputMode: 'decimal',
              placeholder: '0,00 € / kg',
            },
          )}
          {renderInput(
            t('market.addProduct.fields.units'),
            form.left_units,
            (value) => handleIntegerInput(value),
            {
              keyboardType: 'numeric',
              inputMode: 'numeric',
              required: true,
            },
          )}
          {/* Imatge del producte */}
          <View style={styles.imageSection}>
            <Text style={styles.quantityTitle}>Imatge del producte</Text>

            {selectedImage ? (
              <View>
                <Image
                  source={{ uri: selectedImage.uri }}
                  style={styles.imagePreview}
                  resizeMode="cover"
                />

                <Pressable
                  accessibilityRole="button"
                  onPress={() => setSelectedImage(null)}
                  style={({ pressed }) => [
                    styles.imageRemoveButton,
                    { opacity: pressed ? 0.65 : 1 },
                  ]}
                >
                  <Text style={styles.imageRemoveText}>Eliminar imatge</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                onPress={() => void pickImage()}
                style={({ pressed }) => [
                  styles.imagePickerButton,
                  { opacity: pressed ? 0.65 : 1 },
                ]}
              >
                <View style={styles.imageIconWrap}>
                  <Ionicons
                    name="camera-outline"
                    size={28}
                    color={colors.primary}
                  />
                </View>
                <Text style={styles.imagePickerText}>
                  Afegeix una fotografia
                </Text>
                <Text style={styles.imagePickerHint}>
                  Tria una imatge de la galeria per mostrar el producte
                </Text>
              </Pressable>
            )}
          </View>
          <View style={styles.separator} />
          {/* Visibilitat */}
          <View style={styles.visibilityContainer}>
            <View style={styles.visibilityTextContainer}>
              <Text style={styles.quantityTitle}>
                {t('market.addProduct.fields.hidden')}
              </Text>

              <Text style={styles.quantityHint}>
                {t('market.addProduct.fields.hiddenDescription')}
              </Text>
            </View>

            <Switch
              value={form.is_hidden}
              onValueChange={(value) => updateField('is_hidden', value)}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
              thumbColor="#FFFFFF"
            />
          </View>
          {/* Guardar */}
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
              <View style={styles.saveButtonContent}>
                <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
                <Text style={styles.basketButtonText}>
                  {t('market.addProduct.save')}
                </Text>
              </View>
            )}
          </Pressable>
          {/* Cancel·lar */}
          <Pressable
            accessibilityRole="button"
            disabled={saving}
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              {
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text style={styles.backButtonText}>{t('common.cancel')}</Text>
          </Pressable>
          <Text style={styles.footerText}>
            {t('market.addProduct.requiredFields')}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
