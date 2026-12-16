import React from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  Platform,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';

import { useTranslation } from 'react-i18next';

import ConfirmDialog from '@/components/ConfirmDialog';

import * as WebBrowser from 'expo-web-browser';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '@/constants/theme';
import { useBasket } from '@/hooks/use-basket';
import { createBasketCheckoutSession } from '@/services/api_basket';
import { checkoutReturnUrls } from '@/utils/checkoutReturn';
import { getBasketStyles } from '@/styles/basket.styles';

const BASKET_PAGE_SIZE = 12;

function formatPrice(value: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

function formatQuantity(value: number, locale: string) {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 2,
  }).format(value);
}

export default function BasketScreen() {
  const { t, i18n } = useTranslation();

  const { width, height } = useWindowDimensions();
  const scheme = useColorScheme();
  const [editedQuantities, setEditedQuantities] = React.useState<
    Record<string, string>
  >({});
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const styles = getBasketStyles(colors, {
    width,
    height,
    bottomInset: insets.bottom,
  });
  const {
    items,
    total,
    loading,
    refreshing,
    error,
    updatingItemIds,
    reload,
    changeQuantity,
    removeItem,
  } = useBasket();
  const [buying, setBuying] = React.useState(false);
  const [checkoutError, setCheckoutError] = React.useState<string | null>(null);
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [visibleCount, setVisibleCount] = React.useState(BASKET_PAGE_SIZE);
  const loadingMoreRef = React.useRef(false);
  const [selectedProductId, setSelectedProductId] = React.useState<
    string | null
  >(null);
  const removingIdsRef = React.useRef(new Set<string>());
  const router = useRouter();

  const locale = i18n.language || 'ca';

  const handleQuantity = async (itemId: string, quantity: number) => {
    if (quantity <= 0) return;

    try {
      await changeQuantity(itemId, Number(quantity.toFixed(2)));
    } catch {
      // L'error ja queda exposat pel hook.
    }
  };

  const handleRemove = (productId: string) => {
    if (removingIdsRef.current.has(productId)) return;

    setSelectedProductId(productId);
    setShowDeleteDialog(true);
  };

  const confirmRemove = async () => {
    if (!selectedProductId || removingIdsRef.current.has(selectedProductId))
      return;

    const productId = selectedProductId;
    const removingIds = new Set(removingIdsRef.current);
    removingIds.add(productId);
    removingIdsRef.current = removingIds;
    setShowDeleteDialog(false);
    setSelectedProductId(null);

    try {
      await removeItem(productId);
    } catch (err) {
      console.error(t('basket.errors.removeFailed'), err);
    } finally {
      const remainingIds = new Set(removingIdsRef.current);
      remainingIds.delete(productId);
      removingIdsRef.current = remainingIds;
    }
  };

  const cancelRemove = () => {
    setShowDeleteDialog(false);
    setSelectedProductId(null);
  };

  const updateEditedQuantity = (productId: string, value: string) => {
    const normalized = value.replace(',', '.');

    if (/^\d*\.?\d*$/.test(normalized)) {
      setEditedQuantities((prev) => ({
        ...prev,
        [productId]: value,
      }));
    }
  };

  const saveEditedQuantity = async (
    productId: string,
    currentQuantity: number,
  ) => {
    const value = editedQuantities[productId];

    if (value === undefined) return;

    const newQuantity = Number(value.replace(',', '.'));

    if (!Number.isFinite(newQuantity) || newQuantity <= 0) {
      setEditedQuantities((prev) => {
        const updated = { ...prev };
        delete updated[productId];
        return updated;
      });
      return;
    }

    if (newQuantity !== currentQuantity) {
      await handleQuantity(productId, newQuantity);
    }

    setEditedQuantities((prev) => {
      const updated = { ...prev };
      delete updated[productId];
      return updated;
    });
  };

  const loadMoreItems = () => {
    if (loadingMoreRef.current || visibleCount >= items.length) return;

    loadingMoreRef.current = true;
    setVisibleCount((current) =>
      Math.min(current + BASKET_PAGE_SIZE, items.length),
    );
  };

  const handleListScroll = ({
    nativeEvent,
  }: {
    nativeEvent: {
      layoutMeasurement: { height: number };
      contentOffset: { y: number };
      contentSize: { height: number };
    };
  }) => {
    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
    const distanceToBottom =
      contentSize.height - (layoutMeasurement.height + contentOffset.y);

    if (distanceToBottom >= 280) {
      loadingMoreRef.current = false;
      return;
    }

    loadMoreItems();
  };

  const visibleItems = items.slice(0, visibleCount);

  const handleBuyAll = async () => {
    if (buying || items.length === 0) return;

    setBuying(true);
    setCheckoutError(null);

    try {
      const checkoutUrl = await createBasketCheckoutSession();

      if (Platform.OS === 'web') {
        window.location.assign(checkoutUrl);
      } else {
        const result = await WebBrowser.openAuthSessionAsync(
          checkoutUrl,
          checkoutReturnUrls().success_url,
        );
        if (result.type === 'success') {
          router.replace('/payment-complete');
        }
      }
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : t('basket.errors.checkoutFailed'),
      );
    } finally {
      setBuying(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.muted}>{t('basket.loading')}</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Pressable
        style={({ pressed }) => [
          styles.backButton,
          pressed && styles.backButtonPressed,
        ]}
        onPress={() => {
          if (router.canGoBack()) {
            router.back();
          } else {
            router.replace('/app/market');
          }
        }}
        accessibilityRole="button"
        accessibilityLabel={t('basket.backAccessibility')}
      >
        <Text style={styles.backArrow}>‹</Text>
        <Text style={styles.backButtonText}>{t('basket.back')}</Text>
      </Pressable>

      <View style={styles.header}>
        <Text style={styles.eyebrow}>{t('basket.eyebrow')}</Text>
        <Text style={styles.title}>{t('basket.title')}</Text>
        <Text style={styles.subtitle}>
          {t('basket.itemCount', {
            count: items.length,
          })}
        </Text>
      </View>

      {error ? (
        <View style={styles.errorBox}>
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>
              {error.startsWith('basket.') || error.startsWith('market.')
                ? t(error)
                : error}
            </Text>
            <Pressable onPress={() => void reload()}>
              <Text style={styles.retry}>{t('basket.retry')}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {checkoutError ? (
        <View style={styles.errorBox}>
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{checkoutError}</Text>
          </View>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={handleListScroll}
        scrollEventThrottle={300}
      >
        {items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>🛒</Text>
            <Text style={styles.emptyTitle}>{t('basket.emptyTitle')}</Text>
            <Text style={styles.muted}>{t('basket.emptyDescription')}</Text>
          </View>
        ) : (
          visibleItems.map((item) => {
            const quantity = Number(item.quantity) || 0;
            const price = Number(item.price_per_kg) || 0;
            const subtotal = quantity * price;
            const productId = item.product_id;
            const updating = updatingItemIds.has(productId);
            const imageUrl = item.image_urls?.[0] ?? item.image_url;

            return (
              <View key={item.id} style={styles.itemCard}>
                <View style={styles.itemTop}>
                  {imageUrl ? (
                    <Image
                      source={{ uri: imageUrl }}
                      style={styles.productImage}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Text style={styles.placeholderIcon}>🥬</Text>
                    </View>
                  )}

                  <View style={styles.productInfo}>
                    <Text style={styles.productName}>{item.product}</Text>

                    <Text style={styles.unitPrice}>
                      {formatPrice(price, locale)} {t('basket.perKg')}
                    </Text>

                    <Text style={styles.subtotal}>
                      {formatPrice(subtotal, locale)}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t('basket.removeItem', {
                      product: item.product,
                    })}
                    disabled={updating}
                    onPress={() => handleRemove(productId)}
                    style={styles.removeButton}
                  >
                    <Text style={styles.removeText}>×</Text>
                  </Pressable>
                </View>

                <View style={styles.itemBottom}>
                  <Text style={styles.quantityLabel}>
                    {t('basket.quantity')}
                  </Text>

                  <View style={styles.quantityControls}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('basket.reduceQuantity')}
                      disabled={updating || quantity <= 0.01}
                      onPress={() =>
                        void handleQuantity(productId, quantity - 0.25)
                      }
                      style={styles.quantityButton}
                    >
                      <Text style={styles.quantityButtonText}>−</Text>
                    </Pressable>

                    <TextInput
                      style={styles.quantityInput}
                      value={
                        editedQuantities[productId] ??
                        formatQuantity(quantity, locale)
                      }
                      onChangeText={(value) =>
                        updateEditedQuantity(productId, value)
                      }
                      onBlur={() =>
                        void saveEditedQuantity(productId, quantity)
                      }
                      onSubmitEditing={() =>
                        void saveEditedQuantity(productId, quantity)
                      }
                      keyboardType="decimal-pad"
                      returnKeyType="done"
                      selectTextOnFocus
                      editable={!updating}
                      accessibilityLabel={t('basket.quantityInKg')}
                    />

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t('basket.increaseQuantity')}
                      disabled={updating}
                      onPress={() =>
                        void handleQuantity(productId, quantity + 0.25)
                      }
                      style={styles.quantityButton}
                    >
                      <Text style={styles.quantityButtonText}>+</Text>
                    </Pressable>
                  </View>

                  {updating ? (
                    <ActivityIndicator size="small" color="#287A45" />
                  ) : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <View style={styles.footer}>
        <View style={styles.footerContent}>
          <View style={styles.footerSummary}>
            <Text style={styles.footerLabel}>
              {t('basket.itemCount', {
                count: items.length,
              })}
            </Text>
            <Text style={styles.footerTotal}>{formatPrice(total, locale)}</Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('basket.buyAll')}
            disabled={
              items.length === 0 ||
              refreshing ||
              updatingItemIds.size > 0 ||
              buying
            }
            onPress={() => void handleBuyAll()}
            style={({ pressed }) => [
              styles.buyButton,
              pressed && styles.buyButtonPressed,
              (items.length === 0 ||
                refreshing ||
                updatingItemIds.size > 0 ||
                buying) &&
                styles.disabled,
            ]}
          >
            <Text style={styles.buyButtonText}>
              {buying
                ? t('basket.preparingCheckout')
                : t('basket.buyAllWithTotal', {
                    total: formatPrice(total, locale),
                  })}
            </Text>
          </Pressable>
        </View>
      </View>

      <ConfirmDialog
        visible={showDeleteDialog}
        title={t('basket.removeTitle')}
        message={t('basket.removeMessage')}
        confirmText={t('basket.remove')}
        cancelText={t('basket.cancel')}
        onConfirm={() => void confirmRemove()}
        onCancel={cancelRemove}
      />
    </View>
  );
}
