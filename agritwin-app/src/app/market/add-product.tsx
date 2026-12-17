import React from 'react';

import {
  ActivityIndicator,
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
import MarketProductFormFields, {
  FieldError,
} from '@/components/market/MarketProductFormFields';
import MarketProductImages from '@/components/market/MarketProductImages';
import MarketPromotionFields from '@/components/market/MarketPromotionFields';

import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useProductFormErrors } from '@/hooks/use-product-form-errors';
import { getProductStyles } from '@/styles/add_product.styles';
import { ownProductsRoute } from '@/services/accountType';
import {
  createMarketProduct,
  saveProductPromotion,
} from '@/services/api_market';
import {
  INITIAL_MARKET_PRODUCT_FORM,
  normalizeDecimalInput,
  normalizeUnitsInput,
  getMarketProductFieldErrors,
  parseMarketNumber,
  productErrorMessage,
  type MarketProductFormValues,
} from '@/utils/marketProductForm';
import {
  EMPTY_PROMOTION_FORM,
  getPromotionError,
  isPromotionEmpty,
  type PromotionFormValues,
} from '@/utils/marketPromotion';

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
  const [promotion, setPromotion] = React.useState<PromotionFormValues>(
    EMPTY_PROMOTION_FORM,
  );
  const [promotionError, setPromotionError] = React.useState<string | null>(
    null,
  );
  const [saving, setSaving] = React.useState(false);

  const [alertMessage, setAlertMessage] = React.useState<string | null>(null);
  const [alertTitle, setAlertTitle] = React.useState<string | undefined>();
  const [alertVariant, setAlertVariant] = React.useState<
    'danger' | 'success' | 'warning' | 'info'
  >('info');

  const [selectedImages, setSelectedImages] = React.useState<
    ImagePicker.ImagePickerAsset[]
  >([]);
  const fieldErrors = useProductFormErrors();

  const updateField = <K extends keyof MarketProductFormValues>(
    field: K,
    value: MarketProductFormValues[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
    if (
      field === 'product' ||
      field === 'price' ||
      field === 'price_per_kg' ||
      field === 'left_units'
    ) {
      fieldErrors.clearError(field);
    }
  };

  const addImages = (images: ImagePicker.ImagePickerAsset[]) => {
    setSelectedImages((current) => [...current, ...images]);
    fieldErrors.clearError('photos');
  };

  /** An alert at the top of the form: scroll up so it is seen. */
  const showAlert = (
    message: string,
    variant: 'danger' | 'success' | 'warning' | 'info',
    title?: string,
  ) => {
    setAlertTitle(title);
    setAlertVariant(variant);
    setAlertMessage(message);
    fieldErrors.scrollToTop();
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
        showAlert(
          t('market.addProduct.photoPermissionMessage'),
          'warning',
          t('market.addProduct.photoPermissionTitle'),
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        addImages(result.assets);
      }
    } catch {
      showAlert(
        t('market.addProduct.galleryError'),
        'danger',
        t('common.error'),
      );
    }
  };

  const handleSave = async () => {
    if (saving) return;

    setAlertMessage(null);

    // Every wrong field shows its message under it. The photo is required,
    // so it counts as one more field to check.
    const errors = getMarketProductFieldErrors(form, t, selectedImages.length);
    const promotionMessage = getPromotionError(promotion, t);
    setPromotionError(promotionMessage);
    if (Object.keys(errors).length > 0) {
      fieldErrors.showErrors(errors);
      return;
    }
    fieldErrors.clearAll();
    if (promotionMessage) return;

    setSaving(true);

    try {
      const created = await createMarketProduct({
        product: form.product.trim(),
        tecnical_name: form.tecnical_name.trim() || null,
        description: form.description.trim() || null,
        price: parseMarketNumber(form.price),
        price_per_kg: parseMarketNumber(form.price_per_kg),
        left_units: Number(form.left_units),
        is_hidden: form.is_hidden,
        images: selectedImages,
      });

      if (!isPromotionEmpty(promotion) && promotion.type) {
        await saveProductPromotion(
          String(created.id),
          {
            type: promotion.type,
            starts_on: promotion.starts_on,
            ends_on: promotion.ends_on,
          },
          false,
        );
      }

      showAlert(
        t('market.addProduct.successMessage'),
        'success',
        t('market.addProduct.successTitle'),
      );

      const productsRoute = await ownProductsRoute();
      setTimeout(() => {
        router.replace(productsRoute);
      }, 1800);
    } catch (err) {
      showAlert(
        productErrorMessage(err, t, 'market.addProduct.errors.saveFailed'),
        'danger',
        t('common.error'),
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
        ref={fieldErrors.scrollRef}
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
        <View style={styles.card} onLayout={fieldErrors.onCardLayout}>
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
            <Text style={styles.eyebrow}>{t('market.brandEyebrow')}</Text>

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
          <View onLayout={fieldErrors.onFieldsLayout}>
            <MarketProductFormFields
              form={form}
              styles={styles}
              mutedTextColor={colors.textMuted}
              errors={fieldErrors.errors}
              labels={{
                name: t('market.addProduct.fields.name'),
                technicalName: t('market.addProduct.fields.technicalName'),
                description: t('market.addProduct.fields.description'),
                optional: t('market.addProduct.fields.optional'),
                price: t('market.addProduct.fields.price'),
                pricePerKg: t('market.addProduct.fields.pricePerKg'),
                units: t('market.addProduct.fields.units'),
              }}
              onTextChange={(field, value) => updateField(field, value)}
              onDecimalChange={handleFloatInput}
              onUnitsChange={handleIntegerInput}
            />
          </View>
          <View onLayout={fieldErrors.onPhotosLayout}>
            <MarketProductImages
              newImages={selectedImages}
              disabled={saving}
              title={`${t('market.addProduct.fields.photos')} *`}
              addLabel={t('market.addProduct.fields.addPhotos')}
              onAdd={() => void pickImage()}
              onDropImages={addImages}
              onRemoveNew={(index) =>
                setSelectedImages((current) =>
                  current.filter((_, currentIndex) => currentIndex !== index),
                )
              }
              colors={colors}
            />
            {fieldErrors.errors.photos ? (
              <FieldError
                message={fieldErrors.errors.photos}
                styles={styles}
                testID="product-form-photos-error"
              />
            ) : null}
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
          <View style={styles.separator} />
          <MarketPromotionFields
            value={promotion}
            onChange={(value) => {
              setPromotion(value);
              setPromotionError(null);
            }}
            error={promotionError}
            disabled={saving}
            styles={styles}
            colors={colors}
          />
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
