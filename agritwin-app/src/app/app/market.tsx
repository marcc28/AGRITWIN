import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Animated,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  addBasketItem,
  beginBasketCountMutation,
  deleteBasketItem,
  getBasketCount,
  getCachedBasketCount,
  getBasket,
  subscribeBasketCount,
} from '@/services/api_basket';
import { CLIENT_PROVIDER_PRODUCTS_ROUTE } from '@/services/accountType';
import { getAuth } from '@/services/auth';

import {
  getCachedProductManager,
  refreshProductManager,
} from '@/services/api_product_manager';

import { Ionicons } from '@expo/vector-icons';
import { Colors } from '@/constants/theme';
import { getMarketStyles, getMarketPalette } from '../../styles/market.styles';
import {
  searchMarketProducts,
  type MarketPromotion,
  type PromotionType,
} from '@/services/api_market';
import { activePromotion, isPercentPromotion } from '@/utils/marketPromotion';
import { prefetchImages } from '@/services/imagePrefetch';
import {
  MARKET_PAGE_SIZE,
  marketCountQuery,
  marketPageQuery,
  queryKeys,
} from '@/services/queries';

import { subscribeMarketChanges } from '@/services/cacheInvalidation';
import { queryClient } from '@/services/queryClient';
import BannerAd from '@/components/adBanner/BannerAd';
import MarketSkeleton from '@/components/market/MarketSkeleton';

type Product = {
  id: string | number;
  product: string;
  tecnical_name: string | null;
  price: number;
  price_per_kg: number | null;
  left_units: number;
  is_hidden?: boolean;
  image_urls?: string[] | null;
  image_url?: string | null;
  url_image?: string | null;
  promotion?: MarketPromotion | null;
};

const PAGE_SIZE = MARKET_PAGE_SIZE;
type MarketViewState = {
  searchQuery: string;
  scrollY: number;
  allProducts: Product[];
  products: Product[];
};
const marketViewKey = (language: string) => ['market-view', language] as const;
// Navigation state is session-only and is cleared with the account query cache.
queryClient.setQueryDefaults(['market-view'], { meta: { persist: false } });

function productImage(product: Product) {
  return (
    product.image_urls?.[0] ?? product.image_url ?? product.url_image ?? null
  );
}

function uniqueProducts(products: Product[]) {
  const seen = new Set<string>();
  return products.filter((product) => {
    const id = String(product.id);
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

/** Market data already in the cache (from this session or the last one). */
function readCachedMarket(language: string) {
  const total = queryClient.getQueryData<number>(queryKeys.marketCount);
  const firstPage = queryClient.getQueryData<Product[]>(
    queryKeys.marketPage(0, PAGE_SIZE, language),
  );
  const ready = typeof total === 'number' && Array.isArray(firstPage);
  return {
    ready,
    total: total ?? 0,
    products: Array.isArray(firstPage) ? firstPage : [],
    hasMore: ready ? firstPage.length < total : true,
  };
}

// Per sota d'aquest estoc avisem que en queden poques unitats
const LOW_STOCK = 50;

const euros = (value: number, language: string) =>
  new Intl.NumberFormat(language, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value));

type ProductCardProps = {
  product: Product;
  language: string;
  styles: ReturnType<typeof getMarketStyles>;
  palette: ReturnType<typeof getMarketPalette>;
  buyLabel: string;
  outOfStockLabel: string;
  lowStockLabel: (units: number) => string;
  availableLabel: (units: number) => string;
  hiddenLabel: string;
  promotionLabel: (type: PromotionType) => string;
  viewProductLabel: (name: string) => string;
  onPress: () => void;
  onToggleBasket: () => void;
  addingToBasket: boolean;
  addedToBasket: boolean;
  /** False for a provider: the market has no buy button for them. */
  canBuy: boolean;
};

type ProductPreviewProps = {
  styles: ReturnType<typeof getMarketStyles>;
  children: ReactNode;
  testID: string;
  isHidden?: boolean;
};

function ProductPreview({
  styles,
  children,
  testID,
  isHidden = false,
}: ProductPreviewProps) {
  return (
    <View
      testID={testID}
      style={[styles.priceCard, isHidden && styles.priceCardHidden]}
    >
      {children}
    </View>
  );
}

function HeartbeatBuyButton({
  product,
  label,
  styles,
  outOfStockLabel,
}: {
  product: Product;
  label: string;
  styles: ReturnType<typeof getMarketStyles>;
  outOfStockLabel: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;

  const outOfStock = Number(product.left_units) <= 0;

  useEffect(() => {
    if (outOfStock) {
      scale.setValue(1);
      return;
    }

    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.08,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1.04,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
        Animated.delay(1200),
      ]),
    );

    animation.start();

    return () => {
      animation.stop();
      scale.stopAnimation();
    };
  }, [scale, outOfStock]);

  return (
    <Animated.View
      style={{
        marginLeft: 'auto',
        transform: [{ scale }],
      }}
    >
      <View
        testID={`buy-button-${product.id}`}
        style={[styles.buyBtn, outOfStock && styles.buyBtnDisabled]}
      >
        <Text
          testID={`buy-text-${product.id}`}
          style={[styles.buyText, outOfStock && styles.buyTextDisabled]}
        >
          {outOfStock ? outOfStockLabel : label}
        </Text>
      </View>
    </Animated.View>
  );
}

function ProductCard({
  product,
  language,
  styles,
  palette,
  buyLabel,
  outOfStockLabel,
  lowStockLabel,
  availableLabel,
  hiddenLabel,
  promotionLabel,
  viewProductLabel,
  onPress,
  onToggleBasket,
  addingToBasket,
  addedToBasket,
  canBuy,
  onHover,
  onHoverOut,
}: ProductCardProps & {
  onHover: (pageX: number, pageY: number) => void;
  onHoverOut: () => void;
}) {
  const imageUrl = productImage(product);
  // Only an offer inside its dates is shown.
  const offer = activePromotion(product.promotion);
  const percentOffer = offer && isPercentPromotion(offer.type) ? offer : null;

  const units = Math.max(0, Math.trunc(Number(product.left_units)));

  const isHidden = product.is_hidden === true;
  const outOfStock = units <= 0;
  const lowStock = !outOfStock && units <= LOW_STOCK;

  const stockColor = outOfStock
    ? palette.muted
    : lowStock
      ? palette.warn
      : palette.ok;

  const stockLabel = outOfStock
    ? outOfStockLabel
    : lowStock
      ? lowStockLabel(units)
      : availableLabel(units);

  return (
    <ProductPreview
      styles={styles}
      testID={`product-item-${product.id}`}
      isHidden={isHidden}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          isHidden
            ? `${viewProductLabel(product.product)} · ${hiddenLabel}`
            : viewProductLabel(product.product)
        }
        onPress={onPress}
        onHoverIn={(event) => {
          if (imageUrl) {
            onHover(event.nativeEvent.pageX, event.nativeEvent.pageY);
          }
        }}
        onPointerMove={(event) => {
          if (imageUrl && event.nativeEvent.pointerType === 'mouse') {
            onHover(event.nativeEvent.pageX, event.nativeEvent.pageY);
          }
        }}
        onHoverOut={onHoverOut}
        style={styles.priceTop}
      >
        {imageUrl ? (
          <Image
            source={{ uri: imageUrl }}
            style={styles.thumb}
            resizeMode="cover"
            accessibilityIgnoresInvertColors
          />
        ) : (
          <View style={styles.thumbFallback}>
            <Text style={styles.thumbFallbackText}>
              {product.product.charAt(0).toUpperCase()}
            </Text>
          </View>
        )}

        <View style={styles.info}>
          <Text
            testID={`product-name-${product.id}`}
            style={styles.productName}
            numberOfLines={2}
          >
            {product.product}
          </Text>

          <Text
            testID={`product-technical-name-${product.id}`}
            style={styles.detail}
            numberOfLines={1}
          >
            {product.tecnical_name}
          </Text>

          <View style={[styles.stockRow, isHidden && styles.stockRowHidden]}>
            {!isHidden ? (
              <View
                style={[styles.stockDot, { backgroundColor: stockColor }]}
              />
            ) : null}

            <Text
              testID={`product-units-${product.id}`}
              style={[
                styles.stockText,
                { color: isHidden ? palette.muted : stockColor },
              ]}
            >
              {isHidden ? hiddenLabel : stockLabel}
            </Text>
          </View>

          {offer ? (
            <Text
              testID={`product-promotion-${product.id}`}
              style={styles.promotionTag}
            >
              {promotionLabel(offer.type)}
            </Text>
          ) : null}
        </View>

        <View style={styles.priceMain}>
          {percentOffer ? (
            <Text
              testID={`product-old-price-${product.id}`}
              style={styles.priceOld}
            >
              {euros(product.price, language)} €
            </Text>
          ) : null}
          <Text
            testID={`product-price-${product.id}`}
            style={styles.priceValue}
          >
            {euros(
              percentOffer ? Number(percentOffer.offer_price) : product.price,
              language,
            )}{' '}
            €
          </Text>
        </View>
      </Pressable>

      <View style={styles.priceBottom}>
        <Text
          testID={`product-price-kg-${product.id}`}
          style={styles.smallInfo}
        >
          {product.price_per_kg == null
            ? ''
            : `${euros(product.price_per_kg, language)} €/kg`}
        </Text>

        {canBuy ? (
          <View style={styles.actionButtons}>
            <Pressable
              style={[
                styles.addShoppingButton,
                addedToBasket && styles.addShoppingButtonAdded,
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                addedToBasket
                  ? `Eliminar ${product.product} de la cistella`
                  : `Afegir ${product.product} a la cistella`
              }
              accessibilityState={{
                selected: addedToBasket,
                disabled:
                  isHidden || (!addedToBasket && outOfStock) || addingToBasket,
                busy: addingToBasket,
              }}
              disabled={
                isHidden || (!addedToBasket && outOfStock) || addingToBasket
              }
              onPress={(event) => {
                event.stopPropagation();
                onToggleBasket();
              }}
            >
              {addingToBasket ? (
                <ActivityIndicator size="small" color={palette.ok} />
              ) : addedToBasket ? (
                <Ionicons name="checkmark" size={21} color={palette.ok} />
              ) : (
                <Image
                  source={require('@assets/images/add_shopping.png')}
                  style={styles.addShoppingIcon}
                  resizeMode="contain"
                />
              )}
            </Pressable>
          </View>
        ) : null}
      </View>
    </ProductPreview>
  );
}

type MarketListContentProps = {
  loading: boolean;
  searching: boolean;
  searchError: string;
  products: Product[];
  language: string;
  isSearching: boolean;
  searchQuery: string;
  hasMore: boolean;
  loadingPage: boolean;
  styles: ReturnType<typeof getMarketStyles>;
  palette: ReturnType<typeof getMarketPalette>;
  skeletonCardWidth?: number;
  skeletonGap: number;
  compactSkeleton: boolean;
  buyLabel: string;
  outOfStockLabel: string;
  lowStockLabel: (units: number) => string;
  availableLabel: (units: number) => string;
  hiddenLabel: string;
  promotionLabel: (type: PromotionType) => string;
  noMatchLabel: (query: string) => string;
  noProductsLabel: string;
  viewProductLabel: (name: string) => string;
  loadMoreAccessibilityLabel: string;
  loadingLabel: string;
  loadMoreLabel: string;
  onLoadMore: () => void;
  onOpenProduct: (productId: string | number) => void;
  onToggleBasket: (productId: string | number) => void;
  addingProductIds: Set<string>;
  onHover: (
    title: string,
    imageUrl: string | null | undefined,
    pageX: number,
    pageY: number,
  ) => void;
  basketProductIds: Set<string>;
  onHoverOut: () => void;
  canBuy: boolean;
};

function MarketListContent({
  loading,
  searching,
  searchError,
  products,
  language,
  isSearching,
  searchQuery,
  hasMore,
  loadingPage,
  styles,
  palette,
  skeletonCardWidth,
  skeletonGap,
  compactSkeleton,
  buyLabel,
  outOfStockLabel,
  lowStockLabel,
  availableLabel,
  hiddenLabel,
  promotionLabel,
  noMatchLabel,
  noProductsLabel,
  viewProductLabel,
  loadMoreAccessibilityLabel,
  loadingLabel,
  loadMoreLabel,
  onLoadMore,
  onOpenProduct,
  onToggleBasket,
  addingProductIds,
  basketProductIds,
  onHover,
  onHoverOut,
  canBuy,
}: MarketListContentProps) {
  const uniqueProductList = uniqueProducts(products);

  if (loading || searching) {
    return (
      <MarketSkeleton
        count={PAGE_SIZE}
        cardWidth={skeletonCardWidth}
        gap={skeletonGap}
        compact={compactSkeleton}
      />
    );
  }

  if (searchError) {
    return <Text style={styles.statusText}>{searchError}</Text>;
  }

  if (uniqueProductList.length === 0) {
    const emptyMessage = isSearching
      ? noMatchLabel(searchQuery.trim())
      : noProductsLabel;
    return <Text style={styles.statusText}>{emptyMessage}</Text>;
  }

  return (
    <>
      {uniqueProductList.map((product) => (
        <ProductCard
          key={product.id}
          product={product}
          language={language}
          styles={styles}
          palette={palette}
          buyLabel={buyLabel}
          outOfStockLabel={outOfStockLabel}
          lowStockLabel={lowStockLabel}
          availableLabel={availableLabel}
          hiddenLabel={hiddenLabel}
          promotionLabel={promotionLabel}
          viewProductLabel={viewProductLabel}
          onPress={() => onOpenProduct(product.id)}
          onToggleBasket={() => onToggleBasket(product.id)}
          addingToBasket={addingProductIds.has(String(product.id))}
          addedToBasket={basketProductIds.has(String(product.id))}
          canBuy={canBuy}
          onHover={(pageX, pageY) =>
            onHover(
              product.product,
              product.image_urls?.[0] ?? null,
              pageX,
              pageY,
            )
          }
          onHoverOut={onHoverOut}
        />
      ))}
      {Platform.OS === 'web' && !isSearching && hasMore && (
        <View style={styles.loadMoreWrap}>
          <Pressable
            testID="market-load-more"
            accessibilityRole="button"
            accessibilityLabel={loadMoreAccessibilityLabel}
            disabled={loadingPage}
            onPress={onLoadMore}
            style={({ pressed }) => [
              styles.loadMoreButton,
              pressed && !loadingPage && { opacity: 0.75 },
              loadingPage && { opacity: 0.65 },
            ]}
          >
            <Text style={styles.loadMoreText}>
              {loadingPage ? loadingLabel : loadMoreLabel}
            </Text>
          </Pressable>
        </View>
      )}
      {loadingPage && !loading && (
        <MarketSkeleton
          cardWidth={skeletonCardWidth}
          gap={skeletonGap}
          compact={compactSkeleton}
        />
      )}
    </>
  );
}

type MarketScreenProps = Readonly<{
  /**
   * A client buys from the market. A provider sees every product on sale,
   * including those of other providers, without a buy button or basket.
   */
  canBuy?: boolean;
}>;

export default function MarketTab() {
  return <MarketScreen />;
}

export function MarketScreen({ canBuy = true }: MarketScreenProps) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage || i18n.language || 'ca';
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  const colors = Colors[isDark ? 'dark' : 'light'];
  const { width, height } = useWindowDimensions();
  const compactLandscape = width > height && height < 600;
  const styles = getMarketStyles(colors, { width, height });
  const palette = getMarketPalette(colors);
  const [basketProductIds, setBasketProductIds] = useState<Set<string>>(
    new Set(),
  );
  const basketProductIdsRef = useRef(basketProductIds);
  const skeletonCardWidth =
    typeof styles.priceCard.width === 'number'
      ? styles.priceCard.width
      : undefined;
  const skeletonGap =
    typeof styles.list.gap === 'number' ? styles.list.gap : 12;
  const compactSkeleton = width < 360 || compactLandscape;
  const router = useRouter();
  const marketRef = useRef<View>(null);
  const scrollRef = useRef<ScrollView>(null);
  const [savedView] = useState(() =>
    queryClient.getQueryData<MarketViewState>(marketViewKey(language)),
  );
  const scrollY = useRef(savedView?.scrollY ?? 0);
  const restoredScroll = useRef(false);

  const [basketCount, setBasketCount] = useState(getCachedBasketCount);
  const [username, setUsername] = useState('');
  const [productManager, setProductManager] = useState(false);
  const [productManagerUsername, setProductManagerUsername] = useState<
    string | null
  >(null);

  const [hoverPreview, setHoverPreview] = useState<{
    title: string;
    imageUrl: string;
    left: number;
    top: number;
  } | null>(null);
  const showImagePreview = (
    title: string,
    imageUrl: string | null | undefined,
    pageX: number,
    pageY: number,
  ) => {
    if (!imageUrl) return;

    marketRef.current?.measureInWindow((x, y, width, height) => {
      const previewWidth = 190;
      const previewHeight = 155;
      const offset = 16;

      const cursorX = pageX - x;
      const cursorY = pageY - y;
      const maxLeft = Math.max(8, width - previewWidth - 8);
      const maxTop = Math.max(8, height - previewHeight - 8);
      const requestedLeft =
        cursorX + offset + previewWidth > width - 8
          ? cursorX - previewWidth - offset
          : cursorX + offset;
      const requestedTop =
        cursorY + offset + previewHeight > height - 8
          ? cursorY - previewHeight - offset
          : cursorY + offset;

      const left = Math.min(Math.max(8, requestedLeft), maxLeft);
      const top = Math.min(Math.max(8, requestedTop), maxTop);

      setHoverPreview({
        title,
        imageUrl,
        left,
        top,
      });
    });
  };

  // The first page and the total saved from the last visit are shown at
  // once; they are refreshed from the server right after.
  const [cached] = useState(() => readCachedMarket(language));

  const [products, setProducts] = useState<Product[]>(
    uniqueProducts(savedView?.products ?? cached.products),
  );
  const [allProducts, setAllProducts] = useState<Product[]>(
    uniqueProducts(savedView?.allProducts ?? cached.products),
  );
  const [currentItems, setCurrentItems] = useState<Product[]>([]);
  const [productsTotal, setProductsTotal] = useState(cached.total);

  const [loading, setLoading] = useState(!cached.ready);
  const [loadingPage, setLoadingPage] = useState(false);

  const [searchQuery, setSearchQuery] = useState(savedView?.searchQuery ?? '');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [addingProductIds, setAddingProductIds] = useState<Set<string>>(
    new Set(),
  );
  const addingProductIdsRef = useRef(new Set<string>());

  // The market stays mounted behind the other tabs: when a product changes
  // (a provider creates, edits or withdraws one) the list is loaded again.
  const [marketVersion, setMarketVersion] = useState(0);
  useEffect(
    () => subscribeMarketChanges(() => setMarketVersion((v) => v + 1)),
    [],
  );

  const isSearching = Boolean(searchQuery.trim());
  const loadingMoreRef = useRef(false);
  const [hasMore, setHasMore] = useState(cached.hasMore);
  // Càrrega inicial
  useEffect(() => {
    let active = true;
    const localeCache = readCachedMarket(language);
    const view = queryClient.getQueryData<MarketViewState>(
      marketViewKey(language),
    );
    setProducts(uniqueProducts(view?.products ?? localeCache.products));
    setAllProducts(uniqueProducts(view?.allProducts ?? localeCache.products));
    setCurrentItems(uniqueProducts(view?.products ?? localeCache.products));
    setProductsTotal(localeCache.total);
    setHasMore(localeCache.hasMore);
    setLoading(!localeCache.ready);

    async function loadData() {
      try {
        const [productsCount, productsData] = await Promise.all([
          queryClient.query(marketCountQuery()),
          queryClient.query(marketPageQuery(0, PAGE_SIZE, language)),
        ]);

        if (active) {
          const firstPage = productsData as Product[];
          // Fresh first page; pages already loaded further on are kept.
          const previous =
            queryClient.getQueryData<Product[]>(
              queryKeys.marketPage(PAGE_SIZE, PAGE_SIZE, language),
            ) ?? [];
          const tail = view?.allProducts ?? previous;
          const firstIds = new Set(
            firstPage.map((product) => String(product.id)),
          );
          const merge = uniqueProducts([
            ...firstPage,
            ...tail.filter((product) => !firstIds.has(String(product.id))),
          ]);

          setProductsTotal(productsCount);
          setAllProducts(merge);
          setCurrentItems(merge);
          if (!view?.searchQuery.trim()) setProducts(merge);
          setHasMore(merge.length < productsCount);
          prefetchImages(firstPage.map(productImage));
        }
      } catch (error) {
        console.error('Error carregant les dades del mercat:', error);
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadData();

    return () => {
      active = false;
    };
  }, [language, marketVersion]);

  // Cerca amb debounce
  useEffect(() => {
    if (loading) return;

    const query = searchQuery.trim();
    let active = true;

    setSearchError('');

    // Cerca buida: recuperem els productes originals
    if (!query) {
      setSearching(false);
      setProducts(allProducts);
      setCurrentItems(allProducts);
      return () => {
        active = false;
      };
    }

    const timeout = setTimeout(async () => {
      setSearching(true);

      try {
        const results = await searchMarketProducts(query, language);

        if (active) {
          setProducts(results);
          setCurrentItems(results);
        }
      } catch (error) {
        console.error('Error en la cerca:', error);

        if (active) {
          setSearchError(t('market.errors.searchFailed'));
          setProducts([]);
          setCurrentItems([]);
        }
      } finally {
        if (active) setSearching(false);
      }
    }, 350);

    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [searchQuery, loading, allProducts, language, t]);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadBasketProducts = async () => {
        if (!canBuy) return;
        try {
          const basket = await getBasket();

          if (!active) return;

          const ids = new Set(
            basket.items.map((item) => String(item.product_id)),
          );
          basketProductIdsRef.current = ids;
          setBasketProductIds(ids);
        } catch (error) {
          console.error('Error carregant els productes del basket:', error);
        }
      };

      void loadBasketProducts();

      return () => {
        active = false;
      };
    }, [canBuy]),
  );
  useEffect(() => {}, [searchQuery]);
  useFocusEffect(
    useCallback(() => {
      // A provider has no basket.
      if (!canBuy) return undefined;
      let active = true;
      setBasketCount(getCachedBasketCount());

      const unsubscribe = subscribeBasketCount((count) => {
        if (active) setBasketCount(count);
      });

      const refreshBasketCount = async () => {
        try {
          await getBasketCount();
        } catch {
          // Keep the last known count if the server is temporarily unreachable.
        }
      };

      void refreshBasketCount();
      const interval = setInterval(() => void refreshBasketCount(), 15_000);

      return () => {
        active = false;
        clearInterval(interval);
        unsubscribe();
      };
    }, [canBuy]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const refreshPermission = async () => {
        const auth = await getAuth();
        const currentUsername = auth?.username ?? null;
        if (!active) return;

        setUsername(currentUsername ?? '');

        if (!auth?.token || !currentUsername) {
          setProductManagerUsername(null);
          setProductManager(false);
          return;
        }

        const cachedPermission = getCachedProductManager(currentUsername);
        if (cachedPermission !== undefined) {
          setProductManagerUsername(currentUsername);
          setProductManager(cachedPermission);
        } else {
          setProductManagerUsername(null);
          setProductManager(false);
        }

        try {
          const result = await refreshProductManager();
          if (active && result.username === currentUsername) {
            setProductManagerUsername(currentUsername);
            setProductManager(result.isProductManager);
          }
        } catch {
          // Keep the cached permission while the market is temporarily offline.
        }
      };

      void refreshPermission();
      return () => {
        active = false;
      };
    }, []),
  );

  const loadMoreProducts = async () => {
    if (
      loading ||
      searching ||
      isSearching ||
      loadingMoreRef.current ||
      !hasMore
    ) {
      return;
    }

    loadingMoreRef.current = true;
    setLoadingPage(true);

    try {
      const offset = allProducts.length;

      const batch = (await queryClient.query(
        marketPageQuery(offset, PAGE_SIZE, language),
      )) as Product[];
      prefetchImages(batch.map(productImage));

      if (batch.length === 0) {
        setHasMore(false);
        return;
      }

      const mergedProducts = uniqueProducts([...allProducts, ...batch]);
      setAllProducts(mergedProducts);
      setProducts((previous) => uniqueProducts([...previous, ...batch]));

      // Comprovem si encara queden productes per carregar
      setHasMore(mergedProducts.length < productsTotal);
    } catch (error) {
      console.error('Error carregant més productes:', error);
    } finally {
      loadingMoreRef.current = false;
      setLoadingPage(false);
    }
  };
  const handleScroll = ({
    nativeEvent,
  }: {
    nativeEvent: {
      layoutMeasurement: { height: number };
      contentOffset: { y: number };
      contentSize: { height: number };
    };
  }) => {
    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent;
    scrollY.current = contentOffset.y;

    const distanceFromBottom =
      contentSize.height - (layoutMeasurement.height + contentOffset.y);

    // Carreguem quan falten menys de 200 píxels per arribar al final
    if (distanceFromBottom < 200) {
      void loadMoreProducts();
    }
  };

  const openProduct = (productId: string | number) => {
    // Web scroll events can still be throttled when a product is clicked.
    const node =
      Platform.OS === 'web' ? scrollRef.current?.getScrollableNode() : null;
    const offset =
      typeof node?.scrollTop === 'number' ? node.scrollTop : scrollY.current;
    queryClient.setQueryData<MarketViewState>(marketViewKey(language), {
      searchQuery,
      scrollY: offset,
      allProducts,
      products,
    });
    router.push({
      pathname: '/product/[id]',
      params: { id: String(productId) },
    });
  };
  const toggleProductInBasket = async (productId: string | number) => {
    const id = String(productId);

    if (addingProductIdsRef.current.has(id)) return;

    const removing = basketProductIdsRef.current.has(id);
    const basketCountMutation = beginBasketCountMutation(removing ? -1 : 1);

    const nextAddingIds = new Set(addingProductIdsRef.current);
    nextAddingIds.add(id);
    addingProductIdsRef.current = nextAddingIds;
    setAddingProductIds(nextAddingIds);

    const nextBasketIds = new Set(basketProductIdsRef.current);
    if (removing) {
      nextBasketIds.delete(id);
    } else {
      nextBasketIds.add(id);
    }
    basketProductIdsRef.current = nextBasketIds;
    setBasketProductIds(nextBasketIds);

    try {
      if (removing) {
        await deleteBasketItem(id);
      } else {
        await addBasketItem(id, 1);
      }
      basketCountMutation.commit();
    } catch (error) {
      const restoredBasketIds = new Set(basketProductIdsRef.current);
      if (removing) {
        restoredBasketIds.add(id);
      } else {
        restoredBasketIds.delete(id);
      }
      basketProductIdsRef.current = restoredBasketIds;
      setBasketProductIds(restoredBasketIds);
      basketCountMutation.rollback();

      Alert.alert(
        'Error',
        error instanceof Error
          ? error.message
          : removing
            ? 'No s’ha pogut eliminar el producte. Torna-ho a provar.'
            : 'No s’ha pogut afegir el producte. Torna-ho a provar.',
      );
    } finally {
      const remainingAddingIds = new Set(addingProductIdsRef.current);
      remainingAddingIds.delete(id);
      addingProductIdsRef.current = remainingAddingIds;
      setAddingProductIds(remainingAddingIds);
    }
  };
  return (
    <View
      ref={marketRef}
      collapsable={false}
      testID="market-screen"
      style={{
        flex: 1,
        position: 'relative',
        backgroundColor: colors.background,
      }}
    >
      <View style={styles.TapWrap}>
        <View style={styles.searchWrap}>
          <Image
            source={require('@assets/images/search.png')}
            style={{
              width: compactLandscape ? 16 : 20,
              height: compactLandscape ? 16 : 20,
              marginRight: compactLandscape ? 6 : 10,
            }}
            resizeMode="contain"
          />

          <TextInput
            style={styles.searchInput}
            placeholder={t('market.searchPlaceholder')}
            placeholderTextColor={palette.muted}
            value={searchQuery}
            onChangeText={(value) => {
              scrollY.current = 0;
              scrollRef.current?.scrollTo({ y: 0, animated: false });
              setSearchQuery(value);
            }}
            returnKeyType="search"
          />
          {searchQuery.length > 0 && (
            <Pressable
              style={styles.clearButton}
              accessibilityRole="button"
              accessibilityLabel={t('market.clearSearch')}
              onPress={() => setSearchQuery('')}
            >
              <Text style={styles.clearText}>×</Text>
            </Pressable>
          )}
        </View>

        {canBuy && productManager && productManagerUsername === username ? (
          <Pressable
            testID="header-my-products"
            accessibilityRole="button"
            accessibilityLabel={t('tabs.myProducts')}
            onPress={() => router.push(CLIENT_PROVIDER_PRODUCTS_ROUTE)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.searchBasketButton,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Ionicons name="cube-outline" size={27} color="#000" />
          </Pressable>
        ) : null}
        {canBuy ? (
          <Pressable
            testID="header-market-basket"
            accessibilityRole="button"
            accessibilityLabel={`${t('tabs.market')}: ${basketCount}`}
            onPress={() => router.push('/market/basket')}
            hitSlop={8}
            style={({ pressed }) => [
              styles.searchBasketButton,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <Image
              source={require('@assets/images/shopping.png')}
              style={styles.searchBasketIcon}
              resizeMode="contain"
            />
            <View style={styles.searchBasketBadge}>
              <Text style={styles.searchBasketBadgeText}>
                {basketCount > 99 ? '99+' : basketCount}
              </Text>
            </View>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        ref={scrollRef}
        testID="market-scroll-view"
        onContentSizeChange={(_width, contentHeight) => {
          if (!restoredScroll.current && contentHeight > scrollY.current) {
            scrollRef.current?.scrollTo({
              y: scrollY.current,
              animated: false,
            });
            restoredScroll.current = true;
          }
        }}
        style={styles.scroll}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={300}
      >
        <MarketListContent
          loading={loading}
          searching={searching}
          searchError={searchError}
          products={products}
          language={language}
          isSearching={isSearching}
          searchQuery={searchQuery}
          hasMore={hasMore}
          loadingPage={loadingPage}
          styles={styles}
          palette={palette}
          skeletonCardWidth={skeletonCardWidth}
          skeletonGap={skeletonGap}
          compactSkeleton={compactSkeleton}
          buyLabel={t('market.buy')}
          outOfStockLabel={t('market.stock.outOfStock')}
          lowStockLabel={(units) => t('market.stock.low', { count: units })}
          availableLabel={(units) =>
            t('market.stock.available', { count: units })
          }
          hiddenLabel={t('market.hiddenLabel')}
          promotionLabel={(type) => t(`market.promotion.types.${type}`)}
          noMatchLabel={(query) => t('market.noMatch', { query })}
          noProductsLabel={t('market.noProducts')}
          viewProductLabel={(name) => t('market.viewProduct', { name })}
          loadMoreAccessibilityLabel={t('market.loadMore')}
          loadingLabel={t('market.loading')}
          loadMoreLabel={t('market.loadMore')}
          onLoadMore={loadMoreProducts}
          onOpenProduct={openProduct}
          onToggleBasket={toggleProductInBasket}
          addingProductIds={addingProductIds}
          basketProductIds={basketProductIds}
          onHover={showImagePreview}
          onHoverOut={() => setHoverPreview(null)}
          canBuy={canBuy}
        />
      </ScrollView>
      <View style={styles.bannerWrap}></View>

      {hoverPreview && (
        <View
          pointerEvents="none"
          style={[
            styles.imagePreview,
            { left: hoverPreview.left, top: hoverPreview.top },
          ]}
        >
          <Text style={styles.imagePreviewTitle}>{hoverPreview.title}</Text>
          <Image
            source={{ uri: hoverPreview.imageUrl }}
            style={styles.imagePreviewImage}
            resizeMode="cover"
          />
        </View>
      )}
    </View>
  );
}
