import {
  activePromotion,
  basketItemPrice,
  EMPTY_PROMOTION_FORM,
  getPromotionError,
  isPercentPromotion,
  isPromotionEmpty,
  offerPricePerKg,
  promotionFormValues,
} from '@/utils/marketPromotion';

const translate = (key: string) => key;
const offer = {
  type: 'percent_50' as const,
  starts_on: '2026-12-10',
  ends_on: '2026-12-20',
  is_active: true,
  offer_price: '1.25',
};

describe('market promotion helpers', () => {
  it('fills the form from the saved promotion or leaves it empty', () => {
    expect(promotionFormValues(offer)).toEqual({
      type: 'percent_50',
      starts_on: '2026-12-10',
      ends_on: '2026-12-20',
    });
    expect(promotionFormValues(null)).toBe(EMPTY_PROMOTION_FORM);
    expect(isPromotionEmpty(EMPTY_PROMOTION_FORM)).toBe(true);
    expect(
      isPromotionEmpty({ ...EMPTY_PROMOTION_FORM, ends_on: '2026-12-20' }),
    ).toBe(false);
  });

  it.each([
    [EMPTY_PROMOTION_FORM, null],
    [
      { type: null, starts_on: '2026-12-10', ends_on: '' },
      'market.promotion.errors.typeRequired',
    ],
    [
      { type: 'two_for_one', starts_on: '2026-12-10', ends_on: '' },
      'market.promotion.errors.datesRequired',
    ],
    [
      { type: 'two_for_one', starts_on: '', ends_on: '2026-12-10' },
      'market.promotion.errors.datesRequired',
    ],
    [
      { type: 'percent_20', starts_on: '2026-12-20', ends_on: '2026-12-10' },
      'market.promotion.errors.datesInvalid',
    ],
    [
      { type: 'percent_20', starts_on: '2026-12-10', ends_on: '2026-12-10' },
      null,
    ],
    [
      { type: 'three_for_one', starts_on: '2026-11-30', ends_on: '2027-01-01' },
      null,
    ],
  ] as const)('checks the promotion %#', (values, expected) => {
    expect(getPromotionError(values, translate)).toBe(expected);
  });

  it('shows only an offer inside its dates', () => {
    expect(activePromotion(offer)).toBe(offer);
    expect(activePromotion({ ...offer, is_active: false })).toBeNull();
    expect(activePromotion(null)).toBeNull();
    expect(activePromotion(undefined)).toBeNull();
  });

  it('tells the percent offers from the 2 for 1 and 3 for 1', () => {
    expect(isPercentPromotion('percent_20')).toBe(true);
    expect(isPercentPromotion('percent_50')).toBe(true);
    expect(isPercentPromotion('two_for_one')).toBe(false);
    expect(isPercentPromotion('three_for_one')).toBe(false);
  });

  it('charges the reduced price per kg only for an active percent offer', () => {
    const percent = { ...offer, offer_price_per_kg: '1.55' };

    expect(offerPricePerKg(percent)).toBe(1.55);
    expect(offerPricePerKg({ ...percent, is_active: false })).toBeNull();
    expect(
      offerPricePerKg({
        ...percent,
        type: 'two_for_one',
        offer_price_per_kg: '3.10',
      }),
    ).toBeNull();
    expect(offerPricePerKg({ ...offer, offer_price_per_kg: null })).toBeNull();
    expect(offerPricePerKg(null)).toBeNull();
  });

  it('charges the offer price of a basket item when it has one', () => {
    const item = {
      id: 'row-1',
      product_id: 'tomato',
      product: 'Tomata',
      quantity: 2,
      price_per_kg: 5.2,
    };

    expect(basketItemPrice({ ...item, offer_price_per_kg: '4.16' })).toBe(4.16);
    expect(basketItemPrice(item)).toBe(5.2);
    expect(basketItemPrice({ ...item, offer_price_per_kg: null })).toBe(5.2);
  });
});
