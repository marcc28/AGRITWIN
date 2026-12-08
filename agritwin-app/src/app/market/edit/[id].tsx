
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
import MarketProductFormFields from '@/components/market/MarketProductFormFields';
import MarketProductImages from '@/components/market/MarketProductImages';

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

  const [alertMessage, setAlertMessage] =
    React.useState<AlertMessage | null>(null);

  const [showDeleteConfirm, setShowDeleteConfirm] =
    React.useState(false);

  // --------------------------------------------------
  // GESTIÓ D'ALERTES
  // --------------------------------------------------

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
          "No s'ha indicat cap producte.",
          'danger',
          'Error',
        );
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
            product.price_per_kg !== null &&
            product.price_per_kg !== undefined
              ? String(product.price_per_kg)
              : '',
          left_units: String(product.left_units ?? 0),
          is_hidden: product.is_hidden ?? false,
        });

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

    if (normalized !== null) {
      updateField('left_units', normalized);
    }
  };

  const handleFloatInput = (
    field: 'price' | 'price_per_kg',
    value: string,
  ) => {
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
          'Cal permetre l’accés a la galeria per seleccionar una imatge.',
          'warning',
          'Permís necessari',
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsMultipleSelection: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedImages((current) => [...current, ...result.assets]);
      }
    } catch {
      showAlert(
        'No s’ha pogut obrir la galeria d’imatges.',
        'danger',
        'Error',
      );
    }
  };

  // --------------------------------------------------
  // VALIDACIÓ
  // --------------------------------------------------

  const validateForm = () =>
    validateMarketProductForm(form, t);

  // --------------------------------------------------
  // DESAR ACTUALITZACIONS
  // --------------------------------------------------

  const handleSave = async () => {
    if (saving || deleting || !id) return;

    clearAlert();

    const validationError = validateForm();

    if (validationError) {
      showAlert(
        validationError,
        'danger',
        'Revisa el formulari',
      );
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
        images: selectedImages,
        image_urls: currentImages,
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
        <ActivityIndicator
          size="large"
          color={colors.primary}
        />

        <Text style={{ color: colors.text, marginTop: 12 }}>
          Carregant producte...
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

          {/* BOTÓ ELIMINAR */}

          <Pressable
            testID="edit-product-delete"
            accessibilityRole="button"
            accessibilityLabel={t(
              'market.productManager.deleteProduct',
            )}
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
              <ActivityIndicator
                size="small"
                color={colors.dangerText}
              />
            ) : (
              <Ionicons
                name="close"
                size={23}
                color={colors.dangerText}
              />
            )}
          </Pressable>

          <View style={styles.topLine} />

          {/* CAPÇALERA */}

          <View style={styles.header}>
            <Text style={styles.eyebrow}>
              AGRITWIN · MARKET
            </Text>

            <Text style={styles.title}>
              Editar producte
            </Text>

            <Text style={styles.description}>
              Modifica la informació del teu producte.
            </Text>
          </View>

          {/* ALERTES */}

          {alertMessage && (
            <Alert
              variant={alertMessage.variant}
              title={alertMessage.title}
            >
              {alertMessage.message}
            </Alert>
          )}

          {/* CAMPS DEL FORMULARI */}

          <MarketProductFormFields
            form={form}
            styles={styles}
            mutedTextColor={colors.textMuted}
            labels={{
              name: t('market.addProduct.fields.name'),
              technicalName: t(
                'market.addProduct.fields.technicalName',
              ),
              price: t('market.addProduct.fields.price'),
              pricePerKg: t(
                'market.addProduct.fields.pricePerKg',
              ),
              units: t('market.addProduct.fields.units'),
            }}
            onTextChange={(field, value) =>
              updateField(field, value)
            }
            onDecimalChange={handleFloatInput}
            onUnitsChange={handleIntegerInput}
          />

          <MarketProductImages
            existingImages={currentImages}
            newImages={selectedImages}
            disabled={saving || deleting}
            title="Imatges del producte"
            addLabel="Afegir imatges"
            onAdd={() => void pickImage()}
            onDropImages={(images) =>
              setSelectedImages((current) => [...current, ...images])
            }
            onRemoveExisting={(url) =>
              setCurrentImages((current) => current.filter((item) => item !== url))
            }
            onRemoveNew={(index) =>
              setSelectedImages((current) =>
                current.filter((_, currentIndex) => currentIndex !== index),
              )
            }
            colors={colors}
          />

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

          {/* DESAR */}

          <Pressable
            accessibilityRole="button"
            disabled={saving || deleting}
            onPress={() => void handleSave()}
            style={({ pressed }) => [
              styles.basketButton,
              {
                opacity: pressed || saving || deleting
                  ? 0.65
                  : 1,
              },
            ]}
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.basketButtonText}>
                Guardar canvis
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
                opacity: pressed || saving || deleting
                  ? 0.65
                  : 1,
              },
            ]}
          >
            <Text style={styles.backButtonText}>
              {t('common.cancel')}
            </Text>
          </Pressable>

          <Text style={styles.footerText}>
            * Camps obligatoris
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
            accessibilityLabel={t(
              'market.productManager.deleteConfirmTitle',
            )}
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
                name="trash-outline"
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
              {t('market.productManager.deleteConfirmTitle')}
            </Text>

            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 15,
                lineHeight: 22,
              }}
            >
              {t('market.productManager.deleteConfirmMessage', {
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
                  {t('market.productManager.delete')}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
