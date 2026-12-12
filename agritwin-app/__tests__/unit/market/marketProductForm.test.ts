import {
  INITIAL_MARKET_PRODUCT_FORM,
  normalizeDecimalInput,
  normalizeUnitsInput,
  parseMarketNumber,
  validateMarketProductForm,
} from '@/utils/marketProductForm';

const translate = (key: string) => key;
const validForm = {
  ...INITIAL_MARKET_PRODUCT_FORM,
  product: ' Tomata ',
  price: '2,50',
  price_per_kg: '2.25',
  left_units: '0',
};

describe('market product form helpers', () => {
  it('normalizes accepted decimals and integer quantities', () => {
    expect(normalizeDecimalInput('2,50')).toBe('2.50');
    expect(normalizeDecimalInput('.')).toBe('.');
    expect(normalizeDecimalInput('2.5.0')).toBeNull();
    expect(normalizeUnitsInput('012')).toBe('012');
    expect(normalizeUnitsInput('-1')).toBeNull();
    expect(parseMarketNumber('2,50')).toBe(2.5);
  });

  it.each([
    [{ ...validForm, product: '  ' }, 'market.addProduct.errors.nameRequired'],
    [{ ...validForm, price: '0' }, 'market.addProduct.errors.invalidPrice'],
    [{ ...validForm, price: 'abc' }, 'market.addProduct.errors.invalidPrice'],
    [
      { ...validForm, price_per_kg: '-1' },
      'market.addProduct.errors.invalidPricePerKg',
    ],
    [
      { ...validForm, left_units: '1.5' },
      'market.addProduct.errors.invalidUnits',
    ],
    [
      { ...validForm, left_units: '-1' },
      'market.addProduct.errors.invalidUnits',
    ],
  ])('returns the validation message for invalid values', (form, message) => {
    expect(validateMarketProductForm(form, translate)).toBe(message);
  });

  it('accepts a trimmed name, decimal prices and zero units', () => {
    expect(validateMarketProductForm(validForm, translate)).toBeNull();
  });
});
