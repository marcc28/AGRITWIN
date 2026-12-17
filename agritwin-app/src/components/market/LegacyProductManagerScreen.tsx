import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  RefreshControl,
  SafeAreaView,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import type { MarketProduct } from '@/services/api_market';
import {
  getProductManagerStatus,
  getMyMarketProducts,
  updateMarketProduct,
} from '@/services/api_market';

import { productManagerStyles as styles } from '@/styles/product_manager.styles';

export default function ProductManagerScreen() {
  const router = useRouter();
  const { t } = useTranslation();

  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | number | null>(null);

  const loadProducts = useCallback(async () => {
    try {
      setError(null);

      // Primer comprovem si l'usuari és membre de l'equip.
      const status = await getProductManagerStatus();

      setHasAccess(status.can_manage_products);

      if (!status.can_manage_products) {
        setProducts([]);
        return;
      }

      // Només carreguem els productes creats per aquest usuari.
      const data = await getMyMarketProducts();
      setProducts(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : t('market.legacy.unexpected'),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      void loadProducts();
    }, [loadProducts]),
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void loadProducts();
  }, [loadProducts]);

  const handleHideProduct = (product: MarketProduct) => {
    const newHiddenState = !product.is_hidden;

    Alert.alert(
      newHiddenState
        ? t('market.legacy.hideTitle')
        : t('market.legacy.publishTitle'),
      newHiddenState
        ? t('market.legacy.hideAsk', { name: product.product })
        : t('market.legacy.publishAsk', { name: product.product }),
      [
        {
          text: t('common.dismiss'),
          style: 'cancel',
        },
        {
          text: newHiddenState
            ? t('market.legacy.hide')
            : t('market.legacy.publish'),
          onPress: () => {
            void (async () => {
              try {
                setUpdatingId(product.id);

                await updateMarketProduct(product.id, {
                  is_hidden: newHiddenState,
                });

                await loadProducts();
              } catch (err) {
                Alert.alert(
                  t('common.error'),
                  err instanceof Error
                    ? err.message
                    : t('market.legacy.updateFailed'),
                );
              } finally {
                setUpdatingId(null);
              }
            })();
          },
        },
      ],
    );
  };

  const totalProducts = products.length;
  const publicProducts = products.filter(
    (product) => !product.is_hidden,
  ).length;
  const hiddenProducts = products.filter((product) => product.is_hidden).length;

  const renderProduct = ({ item }: { item: MarketProduct }) => {
    const isUpdating = updatingId === item.id;

    return (
      <View style={styles.productCard}>
        <View style={styles.productImageContainer}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Text style={styles.placeholderIcon}>🌱</Text>
            </View>
          )}
        </View>

        <View style={styles.productInfo}>
          <View style={styles.productTitleRow}>
            <Text style={styles.productName} numberOfLines={1}>
              {item.product}
            </Text>

            <View
              style={[
                styles.statusBadge,
                item.is_hidden ? styles.hiddenBadge : styles.publicBadge,
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  item.is_hidden ? styles.hiddenText : styles.publicText,
                ]}
              >
                {item.is_hidden
                  ? t('market.legacy.private')
                  : t('market.legacy.public')}
              </Text>
            </View>
          </View>

          <Text style={styles.productPrice}>
            {Number(item.price).toFixed(2)} €
            {item.price_per_kg != null
              ? ` · ${Number(item.price_per_kg).toFixed(2)} €/kg`
              : ''}
          </Text>

          <Text style={styles.stockText}>
            {t('market.legacy.units', { count: item.left_units })}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.editButton}
              onPress={() =>
                router.push({
                  pathname: '/market/edit',
                  params: { id: String(item.id) },
                })
              }
            >
              <Text style={styles.editButtonText}>
                {t('market.legacy.edit')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.visibilityButton}
              disabled={isUpdating}
              onPress={() => handleHideProduct(item)}
            >
              {isUpdating ? (
                <ActivityIndicator size="small" color="#347A45" />
              ) : (
                <Text style={styles.visibilityButtonText}>
                  {item.is_hidden
                    ? t('market.legacy.publishMark')
                    : t('market.legacy.hideMark')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#347A45" />
        <Text style={styles.loadingText}>{t('market.legacy.loading')}</Text>
      </SafeAreaView>
    );
  }

  // Si hi ha hagut un error de xarxa o autenticació, el mostrem
  // abans de decidir si l'usuari té accés.
  if (error && !hasAccess) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.noAccessTitle}>
          {t('market.legacy.loadFailed')}
        </Text>
        <Text style={styles.noAccessText}>{error}</Text>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            setLoading(true);
            void loadProducts();
          }}
        >
          <Text style={styles.backButtonText}>{t('market.legacy.retry')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{ marginTop: 15 }}
        >
          <Text style={styles.retryText}>{t('market.legacy.back')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!hasAccess) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.lockIcon}>🔒</Text>
        <Text style={styles.noAccessTitle}>
          {t('market.legacy.restricted')}
        </Text>
        <Text style={styles.noAccessText}>
          {t('market.legacy.restrictedBody')}
        </Text>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>{t('market.legacy.back')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={products}
        keyExtractor={(item) => String(item.id)}
        renderItem={renderProduct}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#347A45"
          />
        }
        ListHeaderComponent={
          <View>
            <View style={styles.header}>
              <Text style={styles.eyebrow}>{t('market.teamEyebrow')}</Text>

              <Text style={styles.welcomeTitle}>
                {t('market.legacy.welcome')}
              </Text>

              <Text style={styles.welcomeDescription}>
                {t('market.legacy.welcomeBody')}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/market/add-product')}
            >
              <Text style={styles.createIcon}>＋</Text>

              <View style={styles.createTextContainer}>
                <Text style={styles.createTitle}>
                  {t('market.legacy.create')}
                </Text>
                <Text style={styles.createSubtitle}>
                  {t('market.legacy.createHint')}
                </Text>
              </View>

              <Text style={styles.createArrow}>›</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>
              {t('market.legacy.summary')}
            </Text>

            <View style={styles.statsContainer}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{totalProducts}</Text>
                <Text style={styles.statLabel}>{t('market.legacy.total')}</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={[styles.statNumber, styles.statNumberPublic]}>
                  {publicProducts}
                </Text>
                <Text style={styles.statLabel}>
                  {t('market.legacy.publicCount')}
                </Text>
              </View>

              <View style={styles.statCard}>
                <Text style={[styles.statNumber, styles.statNumberHidden]}>
                  {hiddenProducts}
                </Text>
                <Text style={styles.statLabel}>
                  {t('market.legacy.privateCount')}
                </Text>
              </View>
            </View>

            <View style={styles.productsHeading}>
              <View>
                <Text style={styles.sectionTitle}>
                  {t('market.legacy.yours')}
                </Text>
                <Text style={styles.productsSubtitle}>
                  {t('market.legacy.yoursHint')}
                </Text>
              </View>

              <Text style={styles.productCount}>{totalProducts}</Text>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={onRefresh}>
                  <Text style={styles.retryText}>
                    {t('market.legacy.retry')}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !error ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>🧺</Text>

              <Text style={styles.emptyTitle}>{t('market.legacy.empty')}</Text>

              <Text style={styles.emptyDescription}>
                {t('market.legacy.emptyHint')}
              </Text>

              <TouchableOpacity
                style={styles.emptyButton}
                onPress={() => router.push('/market/add-product')}
              >
                <Text style={styles.emptyButtonText}>
                  {t('market.legacy.emptyAction')}
                </Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
