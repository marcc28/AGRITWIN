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

import type { MarketProduct } from '@/services/api_market';
import {
  getProductManagerStatus,
  getMyMarketProducts,
  updateMarketProduct,
} from '@/services/api_market';

import { productManagerStyles as styles } from '@/styles/product_manager.styles';

export default function ProductManagerScreen() {
  const router = useRouter();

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
        err instanceof Error ? err.message : 'S’ha produït un error inesperat.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
      newHiddenState ? 'Amagar producte' : 'Publicar producte',
      newHiddenState
        ? `Vols amagar "${product.product}" del mercat públic?`
        : `Vols tornar a publicar "${product.product}"?`,
      [
        {
          text: 'Cancel·lar',
          style: 'cancel',
        },
        {
          text: newHiddenState ? 'Amagar' : 'Publicar',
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
                  'Error',
                  err instanceof Error
                    ? err.message
                    : 'No s’ha pogut actualitzar el producte.',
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
                {item.is_hidden ? 'Privat' : 'Públic'}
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
            {item.left_units} unitats disponibles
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
              <Text style={styles.editButtonText}>✎ Editar</Text>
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
                  {item.is_hidden ? '◎ Publicar' : '◉ Amagar'}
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
        <Text style={styles.loadingText}>Carregant el teu espai...</Text>
      </SafeAreaView>
    );
  }

  // Si hi ha hagut un error de xarxa o autenticació, el mostrem
  // abans de decidir si l'usuari té accés.
  if (error && !hasAccess) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.noAccessTitle}>No s'ha pogut carregar</Text>
        <Text style={styles.noAccessText}>{error}</Text>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            setLoading(true);
            void loadProducts();
          }}
        >
          <Text style={styles.backButtonText}>Torna-ho a provar</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{ marginTop: 15 }}
        >
          <Text style={styles.retryText}>Tornar</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  if (!hasAccess) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.lockIcon}>🔒</Text>
        <Text style={styles.noAccessTitle}>Accés restringit</Text>
        <Text style={styles.noAccessText}>
          Aquest espai és exclusiu per als membres de l'equip de gestió del
          mercat.
        </Text>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>Tornar</Text>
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
              <Text style={styles.eyebrow}>AGRITWIN · EQUIP</Text>

              <Text style={styles.welcomeTitle}>
                Benvingut/da al teu espai!
              </Text>

              <Text style={styles.welcomeDescription}>
                Gestiona els teus productes del mercat des d'un sol lloc.
              </Text>
            </View>

            <TouchableOpacity
              style={styles.createButton}
              onPress={() => router.push('/market/add-product')}
            >
              <Text style={styles.createIcon}>＋</Text>

              <View style={styles.createTextContainer}>
                <Text style={styles.createTitle}>Crear un producte</Text>
                <Text style={styles.createSubtitle}>
                  Afegeix un producte nou al mercat
                </Text>
              </View>

              <Text style={styles.createArrow}>›</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>El teu resum</Text>

            <View style={styles.statsContainer}>
              <View style={styles.statCard}>
                <Text style={styles.statNumber}>{totalProducts}</Text>
                <Text style={styles.statLabel}>Total</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={[styles.statNumber, styles.statNumberPublic]}>
                  {publicProducts}
                </Text>
                <Text style={styles.statLabel}>Públics</Text>
              </View>

              <View style={styles.statCard}>
                <Text style={[styles.statNumber, styles.statNumberHidden]}>
                  {hiddenProducts}
                </Text>
                <Text style={styles.statLabel}>Privats</Text>
              </View>
            </View>

            <View style={styles.productsHeading}>
              <View>
                <Text style={styles.sectionTitle}>Els teus productes</Text>
                <Text style={styles.productsSubtitle}>
                  Administra els productes que has creat.
                </Text>
              </View>

              <Text style={styles.productCount}>{totalProducts}</Text>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
                <TouchableOpacity onPress={onRefresh}>
                  <Text style={styles.retryText}>Torna-ho a provar</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !error ? (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>🧺</Text>

              <Text style={styles.emptyTitle}>Encara no tens productes</Text>

              <Text style={styles.emptyDescription}>
                Comença afegint el teu primer producte al mercat.
              </Text>

              <TouchableOpacity
                style={styles.emptyButton}
                onPress={() => router.push('/market/add-product')}
              >
                <Text style={styles.emptyButtonText}>
                  Crear el primer producte
                </Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
}
