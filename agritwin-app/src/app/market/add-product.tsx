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
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import CustomAlert from '@/components/Alert';
import MarketProductFormFields from '@/components/market/MarketProductFormFields';

import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { getProductStyles } from '@/styles/add_product.styles';
import { createMarketProduct } from '@/services/api_market';
import {
  INITIAL_MARKET_PRODUCT_FORM,
  normalizeDecimalInput,
  normalizeUnitsInput,
  parseMarketNumber,
  validateMarketProductForm,
  type MarketProductFormValues,
} from '@/utils/marketProductForm';

export default function AddProductScreen() {
  const { t } = useTranslation();
  const router = useRouter();

  const { width, height } = useWindowDimensions();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();

  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const styles = getProductStyles(colors, width, height);

  const [form, setForm] = React.useState<MarketProductFormValues>(
    INITIAL_MARKET_PRODUCT_FORM,
  );
  const [saving, setSaving] = React.useState(false);

  const [alertMessage, setAlertMessage] = React.useState<string | null>(null);
  const [alertTitle, setAlertTitle] = React.useState<string | undefined>();
  const [alertVariant, setAlertVariant] = React.useState<
    'danger' | 'success' | 'warning' | 'info'
  >('info');

  const [selectedImage, setSelectedImage] =
    React.useState<ImagePicker.ImagePickerAsset | null>(null);

  const updateField = <K extends keyof MarketProductFormValues>(
    field: K,
    value: MarketProductFormValues[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };
  const handleIntegerInput = (value: string) => {
    const normalized = normalizeUnitsInput(value);
    if (normalized !== null) updateField('left_units', normalized);
  };
  const handleFloatInput = (field: 'price' | 'price_per_kg', value: string) => {
    const normalized = normalizeDecimalInput(value);
    if (normalized !== null) updateField(field, normalized);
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

  const validateForm = () => {
    return validateMarketProductForm(form, t);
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
        price: parseMarketNumber(form.price),
        price_per_kg: form.price_per_kg.trim()
          ? parseMarketNumber(form.price_per_kg)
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
          <MarketProductFormFields
            form={form}
            styles={styles}
            mutedTextColor={colors.textMuted}
            labels={{
              name: t('market.addProduct.fields.name'),
              technicalName: t('market.addProduct.fields.technicalName'),
              price: t('market.addProduct.fields.price'),
              pricePerKg: t('market.addProduct.fields.pricePerKg'),
              units: t('market.addProduct.fields.units'),
            }}
            onTextChange={(field, value) => updateField(field, value)}
            onDecimalChange={handleFloatInput}
            onUnitsChange={handleIntegerInput}
          />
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
