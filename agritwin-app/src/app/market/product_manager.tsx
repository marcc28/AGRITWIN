import { useCallback, useMemo, useState } from 'react';

import {
  ActivityIndicator,
  FlatList,
  Image,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';

import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

import CustomAlert from '@/components/Alert';

import type { MarketProduct } from '@/services/api_market';
import {
  getProductManagerStatus,
  getMyMarketProducts,
  updateMarketProduct,
  withdrawMarketProduct,
} from '@/services/api_market';
import { isProviderAccount } from '@/services/accountType';
import { clearAuth, getAuth } from '@/services/auth';
import { productErrorMessage } from '@/utils/marketProductForm';

import { Colors } from '@/constants/theme';
import { createProductManagerStyles } from '@/styles/product_manager.styles';

type ManagerSection = 'overview' | 'products' | 'legal';

/** Which products the list shows, chosen with the stat cards. */
type ProductFilter = 'all' | 'onSale' | 'withdrawn';

export default function ProductManagerScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const colorScheme = useColorScheme();
  const palette = Colors[colorScheme === 'dark' ? 'dark' : 'light'];
  const styles = createProductManagerStyles(palette);

  const [section, setSection] = useState<ManagerSection>('overview');

  const [products, setProducts] = useState<MarketProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const [isProvider, setIsProvider] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [updatingId, setUpdatingId] = useState<string | number | null>(null);
  const [confirmProduct, setConfirmProduct] = useState<MarketProduct | null>(
    null,
  );

  const [alertMessage, setAlertMessage] = useState<string | null>(null);
  const [alertTitle, setAlertTitle] = useState('');
  const [alertVariant, setAlertVariant] = useState<
    'danger' | 'success' | 'warning' | 'info'
  >('info');

  // --------------------------------------------------
  // CARREGA DE DADES
  // --------------------------------------------------

  const loadProducts = useCallback(async () => {
    try {
      setError(null);

      const auth = await getAuth();
      const providerAccount = isProviderAccount(auth?.account_type);
      setIsProvider(providerAccount);
      if (providerAccount) {
        setSection('products');
        setHasAccess(true);
      } else {
        const status = await getProductManagerStatus();
        setHasAccess(status.can_manage_products);

        if (!status.can_manage_products) {
          setProducts([]);
          return;
        }
      }

      const data = await getMyMarketProducts();
      setProducts(data);
    } catch (err) {
      setError(
        productErrorMessage(err, t, 'market.productManager.unexpectedError'),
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

  const handleLogout = async () => {
    await clearAuth();
    router.replace('/auth/login');
  };

  // --------------------------------------------------
  // ESTADÍSTIQUES
  // --------------------------------------------------

  const totalProducts = products.length;

  const publicProducts = useMemo(
    () => products.filter((product) => !product.is_hidden).length,
    [products],
  );

  const hiddenProducts = totalProducts - publicProducts;

  // The stat cards filter the list: all, on sale or withdrawn products.
  const [filter, setFilter] = useState<ProductFilter>('all');
  const visibleProducts = useMemo(() => {
    if (filter === 'onSale') return products.filter((p) => !p.is_hidden);
    if (filter === 'withdrawn') return products.filter((p) => p.is_hidden);
    return products;
  }, [filter, products]);

  // Pressing the selected filter again shows every product.
  const toggleFilter = (next: ProductFilter) =>
    setFilter((current) => (current === next ? 'all' : next));

  // --------------------------------------------------
  // CANVI DE VISIBILITAT
  // --------------------------------------------------

  const handleHideProduct = (product: MarketProduct) => {
    if (updatingId !== null) return;
    setConfirmProduct(product);
  };

  const confirmVisibilityChange = async () => {
    if (!confirmProduct || updatingId !== null) return;

    const product = confirmProduct;
    const newHiddenState = !product.is_hidden;

    setConfirmProduct(null);
    setUpdatingId(product.id);

    try {
      if (newHiddenState) {
        // Withdraw hides the product from the market and keeps the row.
        await withdrawMarketProduct(product.id);
      } else {
        await updateMarketProduct(product.id, { is_hidden: false });
      }

      setProducts((previous) =>
        previous.map((item) =>
          item.id === product.id
            ? { ...item, is_hidden: newHiddenState }
            : item,
        ),
      );

      setAlertTitle(t('market.productManager.successTitle'));
      setAlertVariant('success');
      setAlertMessage(
        newHiddenState
          ? t('market.productManager.withdrawSuccess', {
              product: product.product,
            })
          : t('market.productManager.publishedSuccess', {
              product: product.product,
            }),
      );
    } catch (err) {
      setAlertTitle(t('market.productManager.actionFailed'));
      setAlertVariant('danger');
      setAlertMessage(
        productErrorMessage(err, t, 'market.productManager.updateFailed'),
      );
    } finally {
      setUpdatingId(null);
    }
  };

  // --------------------------------------------------
  // NAVEGACIÓ
  // --------------------------------------------------

  const navigateTo = (destination: ManagerSection) => {
    setSection(destination);
  };

  const openCreateProduct = () => {
    router.push('/market/add-product');
  };

  const openEditProduct = (id: string | number) => {
    router.push({
      pathname: '/market/edit/[id]',
      params: { id: String(id) },
    });
  };

  // --------------------------------------------------
  // COMPONENTS VISUALS
  // --------------------------------------------------

  const renderNavigation = () => {
    const items: {
      id: ManagerSection;
      label: string;
      icon: keyof typeof Ionicons.glyphMap;
    }[] = [
      {
        id: 'overview',
        label: t('market.productManager.navigation.overview'),
        icon: 'grid-outline',
      },
      {
        id: 'products',
        label: t('market.productManager.navigation.products'),
        icon: 'cube-outline',
      },
      {
        id: 'legal',
        label: t('market.productManager.navigation.legal'),
        icon: 'document-text-outline',
      },
    ];

    return (
      <View style={extraStyles.navigation}>
        {items.map((item) => {
          const active = section === item.id;

          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => navigateTo(item.id)}
              style={[
                extraStyles.navigationItem,
                active && {
                  backgroundColor: palette.primary + '16',
                  borderColor: palette.primary,
                },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={19}
                color={active ? palette.primary : palette.textSecondary}
              />
              <Text
                style={[
                  extraStyles.navigationText,
                  { color: active ? palette.primary : palette.textSecondary },
                  active && extraStyles.navigationTextActive,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const renderStatCard = (
    label: string,
    value: number,
    icon: keyof typeof Ionicons.glyphMap,
    filterValue?: ProductFilter,
  ) => {
    const selected = filterValue !== undefined && filter === filterValue;
    const cardStyle = [
      extraStyles.statCard,
      { borderColor: palette.border, backgroundColor: palette.surface },
      selected && {
        borderColor: palette.primary,
        backgroundColor: palette.primary + '12',
      },
    ];
    const content = (
      <>
        <View
          style={[
            extraStyles.statIcon,
            { backgroundColor: palette.primary + '16' },
          ]}
        >
          <Ionicons name={icon} size={19} color={palette.primary} />
        </View>

        <Text style={[extraStyles.statNumber, { color: palette.text }]}>
          {value}
        </Text>

        <Text style={[extraStyles.statLabel, { color: palette.textSecondary }]}>
          {label}
        </Text>
      </>
    );

    if (filterValue === undefined) {
      return <View style={cardStyle}>{content}</View>;
    }

    return (
      <TouchableOpacity
        testID={`my-products-filter-${filterValue}`}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={t('market.productManager.showFilter', {
          filter: label,
        })}
        style={cardStyle}
        onPress={() => toggleFilter(filterValue)}
      >
        {content}
      </TouchableOpacity>
    );
  };

  const renderProduct = ({ item }: { item: MarketProduct }) => {
    const isUpdating = updatingId === item.id;

    return (
      <View
        testID={`my-product-${item.id}`}
        style={[styles.productCard, { borderColor: palette.border }]}
      >
        <View style={styles.productImageContainer}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.productImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.imagePlaceholder}>
              <Ionicons name="leaf-outline" size={34} color={palette.primary} />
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
                  ? t('market.productManager.withdrawn')
                  : t('market.productManager.onSale')}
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
            {t('market.productManager.unitsAvailable', {
              count: item.left_units,
            })}
          </Text>

          <View style={styles.actions}>
            <TouchableOpacity
              testID={`my-product-edit-${item.id}`}
              style={styles.editButton}
              onPress={() => openEditProduct(item.id)}
            >
              <View style={styles.actionButtonContent}>
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={palette.primary}
                />
                <Text style={styles.editButtonText}>
                  {t('market.productManager.edit')}
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              testID={`my-product-visibility-${item.id}`}
              style={styles.visibilityButton}
              disabled={isUpdating}
              accessibilityRole="button"
              accessibilityLabel={
                item.is_hidden
                  ? t('market.productManager.publishProduct')
                  : t('market.productManager.withdrawProduct')
              }
              onPress={() => handleHideProduct(item)}
            >
              {isUpdating ? (
                <ActivityIndicator size="small" color={palette.primary} />
              ) : (
                <View style={styles.actionButtonContent}>
                  <Ionicons
                    name={item.is_hidden ? 'eye-outline' : 'eye-off-outline'}
                    size={15}
                    color={palette.textSecondary}
                  />
                  <Text style={styles.visibilityButtonText}>
                    {item.is_hidden
                      ? t('market.productManager.publish')
                      : t('market.productManager.withdraw')}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  // --------------------------------------------------
  // PANTALLES DE CONTINGUT
  // --------------------------------------------------

  const renderOverview = () => (
    <View>
      <View style={extraStyles.welcomeCard}>
        <View style={extraStyles.welcomeTextContainer}>
          <Text style={extraStyles.eyebrow}>
            {t('market.productManager.eyebrow')}
          </Text>

          <Text style={extraStyles.welcomeTitle}>
            {t('market.productManager.centerTitle')}
          </Text>

          <Text style={extraStyles.welcomeDescription}>
            {t('market.productManager.centerDescription')}
          </Text>
        </View>

        <View style={extraStyles.welcomeIcon}>
          <Ionicons name="storefront-outline" size={34} color="#FFFFFF" />
        </View>
      </View>

      <Text style={[styles.sectionTitle, extraStyles.sectionTitle]}>
        {t('market.productManager.activitySummary')}
      </Text>

      <View style={extraStyles.statsContainer}>
        {renderStatCard(
          t('market.productManager.totalProducts'),
          totalProducts,
          'cube-outline',
        )}
        {renderStatCard(
          t('market.productManager.onSale'),
          publicProducts,
          'earth-outline',
        )}
        {renderStatCard(
          t('market.productManager.withdrawn'),
          hiddenProducts,
          'eye-off-outline',
        )}
      </View>

      <Text style={[styles.sectionTitle, extraStyles.sectionTitle]}>
        {t('market.productManager.managementTools')}
      </Text>

      <TouchableOpacity
        style={[
          extraStyles.moduleCard,
          { borderColor: palette.border, backgroundColor: palette.surface },
        ]}
        onPress={() => navigateTo('products')}
      >
        <View
          style={[
            extraStyles.moduleIcon,
            { backgroundColor: palette.primary + '16' },
          ]}
        >
          <Ionicons name="cube-outline" size={24} color={palette.primary} />
        </View>

        <View style={extraStyles.moduleInfo}>
          <Text style={[extraStyles.moduleTitle, { color: palette.text }]}>
            {t('market.productManager.productManagement')}
          </Text>
          <Text
            style={[
              extraStyles.moduleDescription,
              { color: palette.textSecondary },
            ]}
          >
            {t('market.productManager.productManagementDescription')}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={20} color={palette.textMuted} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[
          extraStyles.moduleCard,
          { borderColor: palette.border, backgroundColor: palette.surface },
        ]}
        onPress={() => navigateTo('legal')}
      >
        <View
          style={[extraStyles.moduleIcon, { backgroundColor: '#B78A3218' }]}
        >
          <Ionicons name="document-text-outline" size={24} color="#B78A32" />
        </View>

        <View style={extraStyles.moduleInfo}>
          <Text style={[extraStyles.moduleTitle, { color: palette.text }]}>
            {t('market.productManager.legalTerms')}
          </Text>
          <Text
            style={[
              extraStyles.moduleDescription,
              { color: palette.textSecondary },
            ]}
          >
            {t('market.productManager.legalTermsDescription')}
          </Text>
        </View>

        <Ionicons name="chevron-forward" size={20} color={palette.textMuted} />
      </TouchableOpacity>
    </View>
  );

  const renderProducts = () => (
    <View>
      <View style={extraStyles.pageHeading}>
        <View style={{ flex: 1 }}>
          <Text style={[extraStyles.pageTitle, { color: palette.text }]}>
            {isProvider
              ? t('market.productManager.myProductsTitle')
              : t('market.productManager.productManagement')}
          </Text>
          <Text
            style={[
              extraStyles.pageDescription,
              { color: palette.textSecondary },
            ]}
          >
            {isProvider
              ? t('market.productManager.myProductsDescription')
              : t('market.productManager.yourProductsDescription')}
          </Text>
        </View>

        <TouchableOpacity
          testID="my-products-create"
          accessibilityRole="button"
          style={[extraStyles.addButton, { backgroundColor: palette.primary }]}
          onPress={openCreateProduct}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={extraStyles.addButtonText}>
            {t('market.productManager.createProduct')}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={extraStyles.statsContainer}>
        {renderStatCard(
          t('market.productManager.total'),
          totalProducts,
          'cube-outline',
          'all',
        )}
        {renderStatCard(
          t('market.productManager.onSale'),
          publicProducts,
          'earth-outline',
          'onSale',
        )}
        {renderStatCard(
          t('market.productManager.withdrawn'),
          hiddenProducts,
          'eye-off-outline',
          'withdrawn',
        )}
      </View>

      <View style={extraStyles.productsHeading}>
        <View>
          <Text style={[styles.sectionTitle, { marginBottom: 4 }]}>
            {t('market.productManager.yourProducts')}
          </Text>
          <Text style={{ color: palette.textSecondary, fontSize: 13 }}>
            {t('market.productManager.catalogDescription')}
          </Text>
        </View>

        <Text
          testID="my-products-count"
          style={[extraStyles.productCount, { color: palette.primary }]}
        >
          {visibleProducts.length}
        </Text>
      </View>

      {error ? (
        <View style={{ marginBottom: 16 }}>
          <CustomAlert
            variant="danger"
            title={t('market.productManager.updateError')}
          >
            {error}
          </CustomAlert>
        </View>
      ) : null}

      {products.length === 0 && !error ? (
        <View testID="my-products-empty" style={extraStyles.emptyState}>
          <Ionicons
            name="file-tray-outline"
            size={42}
            color={palette.textMuted}
          />
          <Text style={[extraStyles.emptyTitle, { color: palette.text }]}>
            {t('market.productManager.emptyTitle')}
          </Text>
          <Text
            style={[
              extraStyles.emptyDescription,
              { color: palette.textSecondary },
            ]}
          >
            {t('market.productManager.emptyDescription')}
          </Text>
          <TouchableOpacity
            style={[
              extraStyles.addButton,
              { backgroundColor: palette.primary },
            ]}
            onPress={openCreateProduct}
          >
            <Ionicons name="add" size={19} color="#FFFFFF" />
            <Text style={extraStyles.addButtonText}>
              {t('market.productManager.createProduct')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : visibleProducts.length === 0 && !error ? (
        // Products exist, but none matches the selected filter.
        <View testID="my-products-filter-empty" style={extraStyles.emptyState}>
          <Ionicons
            name={filter === 'withdrawn' ? 'eye-off-outline' : 'earth-outline'}
            size={36}
            color={palette.textMuted}
          />
          <Text style={[extraStyles.emptyTitle, { color: palette.text }]}>
            {filter === 'withdrawn'
              ? t('market.productManager.emptyWithdrawn')
              : t('market.productManager.emptyOnSale')}
          </Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={[
              extraStyles.addButton,
              { backgroundColor: palette.primary },
            ]}
            onPress={() => setFilter('all')}
          >
            <Text style={extraStyles.addButtonText}>
              {t('market.productManager.showAll')}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        visibleProducts.map((product) => (
          <View key={String(product.id)}>
            {renderProduct({ item: product })}
          </View>
        ))
      )}
    </View>
  );

  const renderLegal = () => (
    <View>
      <View style={extraStyles.pageHeading}>
        <View style={{ flex: 1 }}>
          <Text style={[extraStyles.pageTitle, { color: palette.text }]}>
            {t('market.productManager.legalTerms')}
          </Text>
          <Text
            style={[
              extraStyles.pageDescription,
              { color: palette.textSecondary },
            ]}
          >
            {t('market.productManager.legalDescription')}
          </Text>
        </View>
      </View>

      <View
        style={[
          extraStyles.legalCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={extraStyles.legalIcon}>
          <Ionicons
            name="document-text-outline"
            size={28}
            color={palette.primary}
          />
        </View>

        <Text style={[extraStyles.moduleTitle, { color: palette.text }]}>
          {t('market.productManager.termsAndConditions')}
        </Text>

        <Text
          style={[
            extraStyles.moduleDescription,
            { color: palette.textSecondary },
          ]}
        >
          {t('market.productManager.termsDescription')}
        </Text>

        <View style={extraStyles.comingSoon}>
          <Ionicons
            name="construct-outline"
            size={16}
            color={palette.textSecondary}
          />
          <Text
            style={{
              color: palette.textSecondary,
              fontSize: 12,
              fontWeight: '600',
            }}
          >
            {t('market.productManager.comingSoon')}
          </Text>
        </View>
      </View>
    </View>
  );

  // --------------------------------------------------
  // ESTATS DE CÀRREGA I ACCÉS
  // --------------------------------------------------

  if (loading) {
    return (
      <View
        style={[
          styles.center,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <ActivityIndicator size="large" color={palette.primary} />
        <Text style={styles.loadingText}>
          {t('market.productManager.loading')}
        </Text>
      </View>
    );
  }

  if (error && !hasAccess) {
    return (
      <View
        style={[
          styles.center,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <CustomAlert
          variant="danger"
          title={t('market.productManager.loadFailed')}
        >
          {error}
        </CustomAlert>

        <TouchableOpacity
          style={styles.backButton}
          onPress={() => {
            setLoading(true);
            void loadProducts();
          }}
        >
          <Text style={styles.backButtonText}>
            {t('market.productManager.retry')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.back()}
          style={{ marginTop: 15 }}
        >
          <Text style={styles.retryText}>
            {t('market.productManager.back')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (!hasAccess) {
    return (
      <View
        style={[
          styles.center,
          { paddingTop: insets.top, paddingBottom: insets.bottom },
        ]}
      >
        <Ionicons
          name="lock-closed-outline"
          size={44}
          color={palette.textMuted}
        />
        <Text style={styles.noAccessTitle}>
          {t('market.productManager.restrictedTitle')}
        </Text>
        <Text style={styles.noAccessText}>
          {t('market.productManager.restrictedDescription')}
        </Text>
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
        >
          <Text style={styles.backButtonText}>
            {t('market.productManager.back')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // --------------------------------------------------
  // RENDER PRINCIPAL
  // --------------------------------------------------

  return (
    <View
      style={[
        styles.container,
        // In the provider area the app header and the tabs already keep the
        // screen inside the safe area.
        {
          paddingTop: isProvider ? 0 : insets.top,
          paddingBottom: isProvider ? 0 : insets.bottom,
        },
      ]}
    >
      {/* A provider has the app header, with the profile and log out. */}
      {!isProvider && (
        <View style={extraStyles.topBar}>
          <View style={extraStyles.topBar}>
            <View style={styles.topBarLeft}>
              {!isProvider && (
                <TouchableOpacity
                  onPress={() => router.dismissTo('/app/market')}
                  style={[
                    styles.backIconButton,
                    { borderColor: palette.border },
                  ]}
                  activeOpacity={0.7}
                >
                  <Ionicons name="arrow-back" size={21} color={palette.text} />
                </TouchableOpacity>
              )}

              <View>
                <Text
                  style={[extraStyles.topBarTitle, { color: palette.text }]}
                >
                  AGRITWIN
                </Text>
                <Text
                  style={[
                    extraStyles.topBarSubtitle,
                    { color: palette.textSecondary },
                  ]}
                >
                  {t('market.productManager.adminPanel')}
                </Text>
              </View>
            </View>
          </View>
          <View style={extraStyles.headerActions}>
            <TouchableOpacity
              style={[
                extraStyles.refreshButton,
                { borderColor: palette.border },
              ]}
              onPress={onRefresh}
              disabled={refreshing}
              accessibilityRole="button"
              accessibilityLabel={t('market.productManager.retry')}
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={palette.primary} />
              ) : (
                <Ionicons
                  name="refresh-outline"
                  size={20}
                  color={palette.text}
                />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              testID="product-manager-logout"
              style={[
                extraStyles.logoutButton,
                {
                  backgroundColor: palette.dangerText + '12',
                  borderColor: palette.dangerText + '35',
                },
              ]}
              onPress={() => void handleLogout()}
              accessibilityRole="button"
              accessibilityLabel={t('settings.logout')}
            >
              <Ionicons
                name="log-out-outline"
                size={18}
                color={palette.dangerText}
              />
              <Text
                style={[
                  extraStyles.logoutButtonText,
                  { color: palette.dangerText },
                ]}
              >
                {t('settings.logout')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {!isProvider && renderNavigation()}

      <FlatList<MarketProduct>
        data={[]}
        renderItem={null}
        contentContainerStyle={extraStyles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
          />
        }
        ListHeaderComponent={
          <View>
            {isProvider ? (
              renderProducts()
            ) : (
              <>
                {section === 'overview' && renderOverview()}
                {section === 'products' && renderProducts()}
                {section === 'legal' && renderLegal()}
              </>
            )}
          </View>
        }
      />

      {/* CONFIRMACIÓ DE VISIBILITAT */}

      <Modal
        visible={confirmProduct !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmProduct(null)}
      >
        <View style={extraStyles.modalOverlay}>
          <View
            style={[
              extraStyles.modalContainer,
              { backgroundColor: palette.surface },
            ]}
          >
            <CustomAlert
              variant="warning"
              title={
                confirmProduct?.is_hidden
                  ? t('market.productManager.publishProduct')
                  : t('market.productManager.withdrawProduct')
              }
            >
              {confirmProduct?.is_hidden
                ? t('market.productManager.confirmPublish', {
                    product: confirmProduct?.product,
                  })
                : t('market.productManager.confirmWithdraw', {
                    product: confirmProduct?.product,
                  })}
            </CustomAlert>

            <View style={extraStyles.modalButtons}>
              <TouchableOpacity
                style={extraStyles.cancelButton}
                onPress={() => setConfirmProduct(null)}
              >
                <Text style={extraStyles.cancelText}>
                  {t('market.productManager.cancel')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="my-product-confirm"
                style={[
                  extraStyles.confirmButton,
                  { backgroundColor: palette.primary },
                ]}
                onPress={() => void confirmVisibilityChange()}
              >
                <Text style={extraStyles.confirmText}>
                  {confirmProduct?.is_hidden
                    ? t('market.productManager.publish')
                    : t('market.productManager.withdraw')}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* RESULTAT DE L'OPERACIÓ */}

      <Modal
        visible={alertMessage !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setAlertMessage(null)}
      >
        <View style={extraStyles.modalOverlay}>
          <View
            style={[
              extraStyles.modalContainer,
              { backgroundColor: palette.surface },
            ]}
          >
            {alertMessage && (
              <CustomAlert variant={alertVariant} title={alertTitle}>
                {alertMessage}
              </CustomAlert>
            )}

            <TouchableOpacity
              style={[
                extraStyles.confirmButton,
                { backgroundColor: palette.primary },
              ]}
              onPress={() => setAlertMessage(null)}
            >
              <Text style={extraStyles.confirmText}>
                {t('market.productManager.ok')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// --------------------------------------------------
// ESTILS COMPLEMENTARIS
// --------------------------------------------------

const extraStyles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
  },
  topBarTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: 1,
  },
  topBarSubtitle: {
    fontSize: 12,
    marginTop: 3,
  },
  refreshButton: {
    width: 42,
    height: 42,
    borderWidth: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  logoutButton: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 13,
  },
  logoutButtonText: {
    fontSize: 12,
    fontWeight: '700',
  },
  navigation: {
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 15,
    paddingBottom: 12,
  },
  navigationItem: {
    flex: 1,
    minHeight: 45,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 7,
  },
  navigationText: {
    fontSize: 12,
    fontWeight: '600',
  },
  navigationTextActive: {
    fontWeight: '800',
  },
  content: {
    paddingHorizontal: 18,
    paddingBottom: 35,
  },
  welcomeCard: {
    backgroundColor: '#347A45',
    borderRadius: 20,
    padding: 22,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 25,
  },
  welcomeTextContainer: {
    flex: 1,
  },
  eyebrow: {
    color: '#D9EAD9',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginBottom: 10,
  },
  welcomeTitle: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    marginBottom: 8,
  },
  welcomeDescription: {
    color: '#E8F2E8',
    fontSize: 13,
    lineHeight: 20,
    maxWidth: 330,
  },
  welcomeIcon: {
    width: 55,
    height: 55,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
  },
  sectionTitle: {
    marginTop: 8,
    marginBottom: 14,
  },
  statsContainer: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 25,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 15,
    padding: 12,
    minWidth: 0,
  },
  statIcon: {
    width: 33,
    height: 33,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statNumber: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    marginTop: 3,
  },
  moduleCard: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 11,
  },
  moduleIcon: {
    width: 47,
    height: 47,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  moduleInfo: {
    flex: 1,
  },
  moduleTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 5,
  },
  moduleDescription: {
    fontSize: 12,
    lineHeight: 18,
  },
  pageHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
    gap: 12,
  },
  pageTitle: {
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 5,
  },
  pageDescription: {
    fontSize: 13,
    lineHeight: 19,
  },
  addButton: {
    minHeight: 43,
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  productsHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  productCount: {
    fontSize: 18,
    fontWeight: '900',
  },
  emptyState: {
    alignItems: 'center',
    padding: 28,
    borderWidth: 1,
    borderColor: '#DCE5DC',
    borderRadius: 17,
    marginTop: 5,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 12,
  },
  emptyDescription: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 7,
    marginBottom: 18,
  },
  legalCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 22,
    alignItems: 'flex-start',
    marginTop: 10,
  },
  legalIcon: {
    width: 53,
    height: 53,
    borderRadius: 16,
    backgroundColor: '#347A4518',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  comingSoon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 18,
    padding: 10,
    borderRadius: 10,
    backgroundColor: '#88888814',
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  modalContainer: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 20,
    padding: 20,
  },
  modalButtons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 15,
  },
  cancelButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#E7E8D8',
  },
  cancelText: {
    color: '#25352A',
    fontSize: 14,
    fontWeight: '700',
  },
  confirmButton: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
    borderRadius: 12,
    marginTop: 12,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
});
