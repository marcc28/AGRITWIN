export type MarketProductFormValues = {
  product: string;
  tecnical_name: string;
  price: string;
  price_per_kg: string;
  left_units: string;
  is_hidden: boolean;
};

export const INITIAL_MARKET_PRODUCT_FORM: MarketProductFormValues = {
  product: '',
  tecnical_name: '',
  price: '',
  price_per_kg: '',
  left_units: '0',
  is_hidden: true,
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

export function validateMarketProductForm(
  form: MarketProductFormValues,
  translate: (key: string) => string,
): string | null {
  if (!form.product.trim()) {
    return translate('market.addProduct.errors.nameRequired');
  }

  const price = parseMarketNumber(form.price);
  if (!form.price.trim() || !Number.isFinite(price) || price <= 0) {
    return translate('market.addProduct.errors.invalidPrice');
  }

  if (form.price_per_kg.trim()) {
    const pricePerKg = parseMarketNumber(form.price_per_kg);
    if (!Number.isFinite(pricePerKg) || pricePerKg <= 0) {
      return translate('market.addProduct.errors.invalidPricePerKg');
    }
  }

  const units = Number(form.left_units);
  if (!form.left_units.trim() || !Number.isInteger(units) || units < 0) {
    return translate('market.addProduct.errors.invalidUnits');
  }

  return null;
}
