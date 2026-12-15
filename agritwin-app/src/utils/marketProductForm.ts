export type MarketProductFormValues = {
  product: string;
  tecnical_name: string;
  description: string;
  price: string;
  price_per_kg: string;
  left_units: string;
  is_hidden: boolean;
};

export const INITIAL_MARKET_PRODUCT_FORM: MarketProductFormValues = {
  product: '',
  tecnical_name: '',
  description: '',
  price: '',
  price_per_kg: '',
  left_units: '0',
  // A new product goes on sale unless the provider hides it.
  is_hidden: false,
};

export function normalizeDecimalInput(value: string): string | null {
  const normalized = value.replace(',', '.');
  return /^\d*\.?\d*$/.test(normalized) ? normalized : null;
}

export function normalizeUnitsInput(value: string): string | null {
  return /^\d*$/.test(value) ? value : null;
}

export function parseMarketNumber(value: string): number {
  return Number(value.replace(',', '.'));
}

/** The required parts of a product, in the order the form shows them. */
export type MarketProductField =
  'product' | 'price' | 'price_per_kg' | 'left_units' | 'photos';

export type MarketProductFieldErrors = Partial<
  Record<MarketProductField, string>
>;

/**
 * Checks every field a product needs: photo, name, price, price per kilo and
 * units. The technical name and the description may stay empty. Each wrong
 * field gets its own message, shown under the field.
 */
export function getMarketProductFieldErrors(
  form: MarketProductFormValues,
  translate: (key: string) => string,
  photoCount?: number,
): MarketProductFieldErrors {
  const errors: MarketProductFieldErrors = {};

  if (!form.product.trim()) {
    errors.product = translate('market.addProduct.errors.nameRequired');
  }

  const price = parseMarketNumber(form.price);
  if (!form.price.trim() || !Number.isFinite(price) || price <= 0) {
    errors.price = translate('market.addProduct.errors.invalidPrice');
  }

  const pricePerKg = parseMarketNumber(form.price_per_kg);
  if (
    !form.price_per_kg.trim() ||
    !Number.isFinite(pricePerKg) ||
    pricePerKg <= 0
  ) {
    errors.price_per_kg = translate(
      'market.addProduct.errors.invalidPricePerKg',
    );
  }

  const units = Number(form.left_units);
  if (!form.left_units.trim() || !Number.isInteger(units) || units < 0) {
    errors.left_units = translate('market.addProduct.errors.invalidUnits');
  }

  if (photoCount !== undefined && photoCount <= 0) {
    errors.photos = translate('market.addProduct.errors.photoRequired');
  }

  return errors;
}

/** The first wrong field of the product, as one message, or null. */
export function validateMarketProductForm(
  form: MarketProductFormValues,
  translate: (key: string) => string,
  photoCount?: number,
): string | null {
  const errors = getMarketProductFieldErrors(form, translate, photoCount);
  // The photo is checked first, as it is the part people forget most.
  return (
    errors.photos ??
    errors.product ??
    errors.price ??
    errors.price_per_kg ??
    errors.left_units ??
    null
  );
}

/** Error codes the backend sends for a product, with their texts. */
const PRODUCT_ERROR_KEYS: Record<string, string> = {
  PRODUCT_PHOTO_REQUIRED: 'market.addProduct.errors.photoRequired',
  PRODUCT_NOT_FOUND: 'market.productManager.errors.notFound',
  PRODUCT_NOT_OWNED: 'market.productManager.errors.notOwned',
  PRODUCT_MANAGER_REQUIRED: 'market.productManager.errors.notAllowed',
  PROMOTION_ALREADY_EXISTS: 'market.promotion.errors.alreadyExists',
  PROMOTION_NOT_FOUND: 'market.promotion.errors.notFound',
};

/** Shows a backend error code in the user's language. */
export function productErrorMessage(
  error: unknown,
  translate: (key: string) => string,
  fallbackKey: string,
): string {
  if (!(error instanceof Error) || !error.message) {
    return translate(fallbackKey);
  }
  const key = PRODUCT_ERROR_KEYS[error.message];
  return key ? translate(key) : error.message;
}
