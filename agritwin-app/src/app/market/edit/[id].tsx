import React from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';

import {
  ActivityIndicator,
  Alert as NativeAlert,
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

import CustomAlert from '@/components/Alert';
import MarketProductFormFields from '@/components/market/MarketProductFormFields';
import { useTranslation } from 'react-i18next';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors } from '@/constants/theme';
import { getProductStyles } from '@/styles/add_product.styles';
import {
  INITIAL_MARKET_PRODUCT_FORM,
  normalizeDecimalInput,
  normalizeUnitsInput,
  parseMarketNumber,
  validateMarketProductForm,
  type MarketProductFormValues,
} from '@/utils/marketProductForm';

import {
  deleteMarketProduct,
  getMarketProduct,
  updateMarketProduct,
} from '@/services/api_market';

export default function EditProductScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { width, height } = useWindowDimensions();
  const scheme = useColorScheme();
  const insets = useSafeAreaInsets();

  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const styles = getProductStyles(colors, width, height);

  const [form, setForm] = React.useState<MarketProductFormValues>(
    INITIAL_MARKET_PRODUCT_FORM,
  );

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  const [currentImage, setCurrentImage] = React.useState<string | null>(null);
  const [imageHovered, setImageHovered] = React.useState(false);
  const [selectedImage, setSelectedImage] =
    React.useState<ImagePicker.ImagePickerAsset | null>(null);
  const [removeImage, setRemoveImage] = React.useState(false);

  const [alertMessage, setAlertMessage] = React.useState<string | null>(null);
  const [alertTitle, setAlertTitle] = React.useState<string | undefined>();
  const [alertVariant, setAlertVariant] = React.useState<
    'danger' | 'success' | 'warning' | 'info'
  >('info');

  const showAlert = (
    message: string,
    variant: 'danger' | 'success' | 'warning' | 'info',
    title?: string,
  ) => {
    setAlertMessage(message);
    setAlertVariant(variant);
    setAlertTitle(title);
  };

  // --------------------------------------------------
  // CARREGAR PRODUCTE
  // --------------------------------------------------

  React.useEffect(() => {
    let active = true;

    const loadProduct = async () => {
      if (!id) {
        showAlert("No s'ha indicat cap producte.", 'danger', 'Error');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);

        const product = await getMarketProduct(String(id));

        if (!active) return;

        setForm({
          product: product.product ?? '',
          tecnical_name: product.tecnical_name ?? '',
          price: String(product.price ?? ''),
          price_per_kg:
            product.price_per_kg !== null && product.price_per_kg !== undefined
              ? String(product.price_per_kg)
              : '',
          left_units: String(product.left_units ?? 0),
          is_hidden: product.is_hidden ?? false,
        });

        setCurrentImage(product.image_url ?? null);
      } catch (error) {
        if (!active) return;

        showAlert(
          error instanceof Error
            ? error.message
            : 'No s’ha pogut carregar el producte.',
          'danger',
          'Error',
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
          'Cal permetre l’accés a la galeria per seleccionar una imatge.',
          'warning',
          'Permís necessari',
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
        setRemoveImage(false);
      }
    } catch {
      showAlert('No s’ha pogut obrir la galeria d’imatges.', 'danger', 'Error');
    }
  };

  // --------------------------------------------------
  // VALIDACIÓ
  // --------------------------------------------------

  const validateForm = () => validateMarketProductForm(form, t);

  // --------------------------------------------------
  // DESAR ACTUALITZACIONS
  // --------------------------------------------------

  const handleSave = async () => {
    if (saving || !id) return;

    setAlertMessage(null);

    const validationError = validateForm();

    if (validationError) {
      showAlert(validationError, 'danger', 'Revisa el formulari');
      return;
    }

    try {
      setSaving(true);

      await updateMarketProduct(String(id), {
        product: form.product.trim(),
        tecnical_name: form.tecnical_name.trim() || null,
        price: parseMarketNumber(form.price),
        price_per_kg: form.price_per_kg.trim()
          ? parseMarketNumber(form.price_per_kg)
          : null,
        left_units: Number(form.left_units),
        is_hidden: form.is_hidden,
        image: selectedImage,
        remove_image: removeImage,
      });

      showAlert(
        'El producte s’ha actualitzat correctament.',
        'success',
        'Canvis desats',
      );

      setTimeout(() => {
        router.replace('/market/product_manager');
      }, 1800);
    } catch (error) {
      showAlert(
        error instanceof Error
          ? error.message
          : 'No s’han pogut desar els canvis.',
        'danger',
        'Error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!id || saving || deleting) return;

    NativeAlert.alert(
      t('market.productManager.deleteConfirmTitle'),
      t('market.productManager.deleteConfirmMessage', {
        product: form.product,
      }),
      [
        {
          text: t('market.productManager.cancel'),
          style: 'cancel',
        },
        {
          text: t('market.productManager.delete'),
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                setDeleting(true);
                await deleteMarketProduct(String(id));
                showAlert(
                  t('market.productManager.deleteSuccessMessage', {
                    product: form.product,
                  }),
                  'success',
                  t('market.productManager.deleteSuccessTitle'),
                );
                setTimeout(() => {
                  router.replace('/market/product_manager');
                }, 1200);
              } catch (error) {
                showAlert(
                  error instanceof Error
                    ? error.message
                    : t('market.productManager.deleteFailedMessage'),
                  'danger',
                  t('market.productManager.deleteFailedTitle'),
                );
              } finally {
                setDeleting(false);
              }
            })();
          },
        },
      ],
    );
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
          Carregant producte...
        </Text>
      </View>
    );
  }

  // --------------------------------------------------
  // VISTA
  // --------------------------------------------------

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

          <View style={styles.topLine} />

          <View style={styles.header}>
            <Text style={styles.eyebrow}>AGRITWIN · MARKET</Text>

            <Text style={styles.title}>Editar producte</Text>

            <Text style={styles.description}>
              Modifica la informació del teu producte.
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

          {/* IMATGE DEL PRODUCTE */}
          <View style={styles.imageSection}>
            {selectedImage || (currentImage && !removeImage) ? (
              <View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Canviar imatge del producte"
                  disabled={saving}
                  onHoverIn={() => setImageHovered(true)}
                  onHoverOut={() => setImageHovered(false)}
                  onPress={() => void pickImage()}
                  style={({ pressed }) => [
                    styles.imagePreviewContainer,
                    {
                      opacity: saving ? 0.6 : 1,
                      transform: [{ scale: pressed ? 0.99 : 1 }],
                    },
                  ]}
                >
                  <Image
                    source={{
                      uri: selectedImage?.uri ?? currentImage ?? undefined,
                    }}
                    style={styles.imagePreview}
                    resizeMode="cover"
                  />

                  <View
                    pointerEvents="none"
                    style={[
                      styles.imageHoverOverlay,
                      {
                        backgroundColor: 'rgba(0, 0, 0, 0.45)',
                        opacity: imageHovered ? 1 : 0,
                      },
                    ]}
                  >
                    <Ionicons name="camera-outline" size={30} color="#FFFFFF" />
                    <Text style={styles.imageHoverText}>Canviar imatge</Text>
                  </View>
                </Pressable>

                {selectedImage ? (
                  <Text style={styles.quantityHint}>
                    Imatge nova seleccionada. Es pujarà quan desis els canvis.
                  </Text>
                ) : null}

                <View style={styles.imageActions}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() => {
                      if (selectedImage) {
                        setSelectedImage(null);
                      } else {
                        setRemoveImage(true);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.imageActionDanger,
                      { opacity: pressed || saving ? 0.65 : 1 },
                    ]}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={17}
                      color={colors.dangerText}
                    />
                    <Text style={styles.imageActionDangerText}>
                      {selectedImage ? 'Desfer canvi' : 'Eliminar imatge'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View>
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void pickImage()}
                  style={({ pressed }) => [
                    styles.imagePickerButton,
                    { opacity: pressed || saving ? 0.65 : 1 },
                  ]}
                >
                  <View style={styles.imageIconWrap}>
                    <Ionicons
                      name="camera-outline"
                      size={27}
                      color={colors.primary}
                    />
                  </View>
                  <Text style={styles.imagePickerText}>Afegeix una imatge</Text>
                  <Text style={styles.imagePickerHint}>
                    Selecciona una fotografia per al producte
                  </Text>
                </Pressable>

                {removeImage ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRemoveImage(false)}
                    style={styles.imageRestoreButton}
                  >
                    <Text style={styles.imageRestoreText}>
                      Restaurar la imatge actual
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            )}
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
              onValueChange={(value) => updateField('is_hidden', value)}
              trackColor={{
                false: colors.border,
                true: colors.primary,
              }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* DESAR */}

          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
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
              <Text style={styles.basketButtonText}>Guardar canvis</Text>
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
                opacity: pressed ? 0.65 : 1,
              },
            ]}
          >
            <Text style={styles.backButtonText}>{t('common.cancel')}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
            onPress={handleDelete}
            style={({ pressed }) => [
              styles.backButton,
              {
                marginTop: 12,
                borderWidth: 1,
                borderColor: colors.dangerText,
                opacity: pressed || saving || deleting ? 0.65 : 1,
              },
            ]}
          >
            {deleting ? (
              <ActivityIndicator color={colors.dangerText} />
            ) : (
              <Text style={{ color: colors.dangerText, fontWeight: '700' }}>
                {t('market.productManager.deleteProduct')}
              </Text>
            )}
          </Pressable>

          <Text style={styles.footerText}>* Camps obligatoris</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
