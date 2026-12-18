import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';

import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';

import Alert from '@/components/Alert';
import MarketProductFormFields, {
  FieldError,
} from '@/components/market/MarketProductFormFields';
import MarketProductImages from '@/components/market/MarketProductImages';
import MarketPromotionFields from '@/components/market/MarketPromotionFields';

import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { useProductFormErrors } from '@/hooks/use-product-form-errors';
import { getProductStyles } from '@/styles/add_product.styles';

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
  promotionFormValues,
  type PromotionFormValues,
} from '@/utils/marketPromotion';

import { ownProductsRoute } from '@/services/accountType';
import {
  getMyMarketProduct,
  saveProductPromotion,
  updateMarketProduct,
  withdrawMarketProduct,
} from '@/services/api_market';

type AlertVariant = 'danger' | 'success' | 'warning' | 'info';

type AlertMessage = {
  title?: string;
  message: string;
  variant: AlertVariant;
};

export default function EditProductScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { width, height } = useWindowDimensions();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();

  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const styles = getProductStyles(colors, width, height);

  // --------------------------------------------------
  // ESTATS
  // --------------------------------------------------

  const [form, setForm] = React.useState<MarketProductFormValues>(
    INITIAL_MARKET_PRODUCT_FORM,
  );

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [currentImages, setCurrentImages] = React.useState<string[]>([]);
  const [selectedImages, setSelectedImages] = React.useState<
    ImagePicker.ImagePickerAsset[]
  >([]);

  const [alertMessage, setAlertMessage] = React.useState<AlertMessage | null>(
    null,
  );

  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);

  const [promotion, setPromotion] =
    React.useState<PromotionFormValues>(EMPTY_PROMOTION_FORM);
  const [hasPromotion, setHasPromotion] = React.useState(false);
  const [promotionError, setPromotionError] = React.useState<string | null>(
    null,
  );

  // --------------------------------------------------
  // GESTIÓ D'ALERTES
  // --------------------------------------------------

  const fieldErrors = useProductFormErrors();

  // An alert at the top of the form: scroll up so it is seen.
  const showAlert = (
    message: string,
    variant: AlertVariant,
    title?: string,
  ) => {
    setAlertMessage({
      message,
      variant,
      title,
    });
    fieldErrors.scrollToTop();
  };

  const clearAlert = () => {
    setAlertMessage(null);
  };

  // --------------------------------------------------
  // CARREGAR PRODUCTE
  // --------------------------------------------------

  React.useEffect(() => {
    let active = true;

    const loadProduct = async () => {
      if (!id) {
        showAlert(
          t('market.editProduct.missingId'),
          'danger',
          t('common.error'),
        );
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        // The own product is read even when it is withdrawn.
        const product = await getMyMarketProduct(String(id));

        if (!active) return;

        setForm({
          product: product.product ?? '',
          tecnical_name: product.tecnical_name ?? '',
          description: product.description ?? '',
          price: String(product.price ?? ''),
          price_per_kg:
            product.price_per_kg !== null && product.price_per_kg !== undefined
              ? String(product.price_per_kg)
              : '',
          left_units: String(product.left_units ?? 0),
          is_hidden: product.is_hidden ?? false,
        });

        setPromotion(promotionFormValues(product.promotion));
        setHasPromotion(Boolean(product.promotion));

        setCurrentImages(
          product.image_urls?.length
            ? product.image_urls
            : product.image_url
              ? [product.image_url]
              : [],
        );
      } catch (error) {
        if (!active) return;

        showAlert(
          productErrorMessage(error, t, 'market.editProduct.loadFailed'),
          'danger',
          t('common.error'),
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void loadProduct();

    return () => {
      active = false;
    };
    // `t` only changes with the language; the product is loaded once per id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // --------------------------------------------------
  // ACTUALITZAR FORMULARI
  // --------------------------------------------------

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

  const handleIntegerInput = (value: string) => {
    const normalized = normalizeUnitsInput(value);

    if (normalized !== null) {
      updateField('left_units', normalized);
    }
  };

  const handleFloatInput = (field: 'price' | 'price_per_kg', value: string) => {
    const normalized = normalizeDecimalInput(value);

    if (normalized !== null) {
      updateField(field, normalized);
    }
  };

  // --------------------------------------------------
  // SELECCIONAR IMATGE
  // --------------------------------------------------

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

  // --------------------------------------------------
  // VALIDACIÓ
  // --------------------------------------------------

  // --------------------------------------------------
  // DESAR ACTUALITZACIONS
  // --------------------------------------------------

  const handleSave = async () => {
    if (saving || deleting || !id) return;

    clearAlert();

    // Every wrong field shows its message under it. Without a new photo the
    // current one stays, but at least one photo is needed.
    const errors = getMarketProductFieldErrors(
      form,
      t,
      currentImages.length + selectedImages.length,
    );
    const promotionMessage = getPromotionError(promotion, t);
    setPromotionError(promotionMessage);
    if (Object.keys(errors).length > 0) {
      fieldErrors.showErrors(errors);
      return;
    }
    fieldErrors.clearAll();
    if (promotionMessage) return;

    try {
      setSaving(true);

      await updateMarketProduct(String(id), {
        product: form.product.trim(),
        tecnical_name: form.tecnical_name.trim() || null,
        description: form.description.trim() || null,
        price: parseMarketNumber(form.price),
        price_per_kg: parseMarketNumber(form.price_per_kg),
        left_units: Number(form.left_units),
        is_hidden: form.is_hidden,
        images: selectedImages,
        image_urls: currentImages,
      });

      // An empty promotion section removes the one the product had.
      await saveProductPromotion(
        String(id),
        isPromotionEmpty(promotion) || !promotion.type
          ? null
          : {
              type: promotion.type,
              starts_on: promotion.starts_on,
              ends_on: promotion.ends_on,
            },
        hasPromotion,
      );

      showAlert(
        t('market.editProduct.savedMessage'),
        'success',
        t('market.editProduct.savedTitle'),
      );

      const productsRoute = await ownProductsRoute();
      setTimeout(() => {
        router.replace(productsRoute);
      }, 1800);
    } catch (error) {
      showAlert(
        productErrorMessage(error, t, 'market.editProduct.saveFailed'),
        'danger',
        t('common.error'),
      );
    } finally {
      setSaving(false);
    }
  };

  // --------------------------------------------------
  // ELIMINAR PRODUCTE
  // --------------------------------------------------

  const handleDelete = () => {
    if (!id || saving || deleting) return;

    clearAlert();
    setShowDeleteConfirm(true);
  };

  const confirmDelete = async () => {
    if (!id || saving || deleting) return;

    try {
      setShowDeleteConfirm(false);
      setDeleting(true);

      // Withdraw hides the product from the market; the row is kept.
      await withdrawMarketProduct(String(id));

      showAlert(
        t('market.productManager.withdrawSuccess', {
          product: form.product,
        }),
        'success',
        t('market.productManager.successTitle'),
      );

      const productsRoute = await ownProductsRoute();
      setTimeout(() => {
        router.replace(productsRoute);
      }, 1200);
    } catch (error) {
      showAlert(
        productErrorMessage(error, t, 'market.productManager.updateFailed'),
        'danger',
        t('market.productManager.actionFailed'),
      );
    } finally {
      setDeleting(false);
    }
  };

  // --------------------------------------------------
  // LOADING
  // --------------------------------------------------

  if (loading) {
    return (
      <View
        style={[
          styles.screen,
          {
            justifyContent: 'center',
            alignItems: 'center',
          },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />

        <Text style={{ color: colors.text, marginTop: 12 }}>
          {t('market.editProduct.loading')}
        </Text>
      </View>
    );
  }

  // --------------------------------------------------
  // VISTA PRINCIPAL
  // --------------------------------------------------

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

          {/* WITHDRAW BUTTON */}

          <Pressable
            testID="edit-product-withdraw"
            accessibilityRole="button"
            accessibilityLabel={t('market.productManager.withdrawProduct')}
            disabled={saving || deleting}
            onPress={handleDelete}
            style={({ pressed }) => ({
              position: 'absolute',
              top: 14,
              right: 14,
              zIndex: 2,
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.dangerText + '14',
              borderWidth: 1,
              borderColor: colors.dangerText + '45',
              opacity: pressed || saving || deleting ? 0.6 : 1,
            })}
          >
            {deleting ? (
              <ActivityIndicator size="small" color={colors.dangerText} />
            ) : (
              <Ionicons
                name="eye-off-outline"
                size={21}
                color={colors.dangerText}
              />
            )}
          </Pressable>

          <View style={styles.topLine} />

          {/* CAPÇALERA */}

          <View style={styles.header}>
            <Text style={styles.eyebrow}>{t('market.brandEyebrow')}</Text>

            <Text style={styles.title}>{t('market.editProduct.title')}</Text>

            <Text style={styles.description}>
              {t('market.editProduct.subtitle')}
            </Text>
          </View>

          {/* ALERTES */}

          {alertMessage && (
            <Alert variant={alertMessage.variant} title={alertMessage.title}>
              {alertMessage.message}
            </Alert>
          )}

          {/* CAMPS DEL FORMULARI */}

          <View onLayout={fieldErrors.onFieldsLayout}>
            <MarketProductFormFields
              form={form}
              errors={fieldErrors.errors}
              styles={styles}
              mutedTextColor={colors.textMuted}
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
              existingImages={currentImages}
              newImages={selectedImages}
              disabled={saving || deleting}
              title={`${t('market.addProduct.fields.photos')} *`}
              addLabel={t('market.addProduct.fields.addPhotos')}
              onAdd={() => void pickImage()}
              onDropImages={addImages}
              onRemoveExisting={(url) =>
                setCurrentImages((current) =>
                  current.filter((item) => item !== url),
                )
              }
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

          {/* VISIBILITAT */}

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
              disabled={saving || deleting}
              onValueChange={(value) => updateField('is_hidden', value)}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={styles.separator} />

          {/* PROMOCIÓ */}

          <MarketPromotionFields
            value={promotion}
            onChange={(value) => {
              setPromotion(value);
              setPromotionError(null);
            }}
            error={promotionError}
            disabled={saving || deleting}
            styles={styles}
            colors={colors}
          />

          {/* DESAR */}

          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.basketButton,
              {
                opacity: pressed || saving || deleting ? 0.65 : 1,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.basketButtonText}>
                {t('market.editProduct.save')}
              </Text>
            )}
          </Pressable>

          {/* CANCEL·LAR */}

          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.backButton,
              {
                opacity: pressed || saving || deleting ? 0.65 : 1,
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

      <Modal
        visible={showDeleteConfirm}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setShowDeleteConfirm(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: 'center',
            alignItems: 'center',
            padding: 24,
            backgroundColor: colors.overlay,
          }}
        >
          <View
            accessibilityRole="alert"
            accessibilityLabel={t('market.productManager.withdrawProduct')}
            style={{
              width: '100%',
              maxWidth: 420,
              padding: 22,
              borderRadius: 16,
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
              elevation: 10,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: 0.2,
              shadowRadius: 12,
            }}
          >
            <View
              style={{
                width: 48,
                height: 48,
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 24,
                backgroundColor: colors.dangerBackground,
                marginBottom: 16,
              }}
            >
              <Ionicons
                name="eye-off-outline"
                size={23}
                color={colors.dangerText}
              />
            </View>

            <Text
              style={{
                color: colors.text,
                fontSize: 20,
                fontWeight: '700',
                marginBottom: 8,
              }}
            >
              {t('market.productManager.withdrawProduct')}
            </Text>

            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 15,
                lineHeight: 22,
              }}
            >
              {t('market.productManager.confirmWithdraw', {
                product: form.product,
              })}
            </Text>

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                marginTop: 24,
              }}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => setShowDeleteConfirm(false)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  borderRadius: 8,
                  borderWidth: 1,
                  borderColor: colors.border,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ color: colors.text, fontWeight: '600' }}>
                  {t('market.productManager.cancel')}
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                disabled={deleting}
                onPress={() => void confirmDelete()}
                style={({ pressed }) => ({
                  minHeight: 44,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 10,
                  paddingHorizontal: 16,
                  borderRadius: 8,
                  backgroundColor:
                    scheme === 'dark' ? '#8F4141' : colors.dangerText,
                  opacity: pressed || deleting ? 0.7 : 1,
                })}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>
                  {t('market.productManager.withdraw')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
