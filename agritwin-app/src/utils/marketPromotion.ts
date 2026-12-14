import type { MarketPromotion, PromotionType } from '@/services/api_market';

export const PROMOTION_TYPES: PromotionType[] = [
  'two_for_one',
  'three_for_one',
  'percent_20',
  'percent_50',
];

/** The promotion part of the owner's product form. */
export type PromotionFormValues = {
  type: PromotionType | null;
  starts_on: string;
  ends_on: string;
};

export const EMPTY_PROMOTION_FORM: PromotionFormValues = {
  type: null,
  starts_on: '',
  ends_on: '',
};

export function promotionFormValues(
  promotion: MarketPromotion | null | undefined,
): PromotionFormValues {
  if (!promotion) return EMPTY_PROMOTION_FORM;
  return {
    type: promotion.type,
    starts_on: promotion.starts_on,
    ends_on: promotion.ends_on,
  };
}

/** An empty section means the product has no promotion. */
export function isPromotionEmpty(values: PromotionFormValues): boolean {
  return !values.type && !values.starts_on && !values.ends_on;
}

/** The message for a wrong promotion, or null when it can be saved. */
export function getPromotionError(
  values: PromotionFormValues,
  translate: (key: string) => string,
): string | null {
  if (isPromotionEmpty(values)) return null;
  if (!values.type) return translate('market.promotion.errors.typeRequired');
  if (!values.starts_on || !values.ends_on) {
    return translate('market.promotion.errors.datesRequired');
  }
  // ISO dates compare in calendar order.
  if (values.ends_on < values.starts_on) {
    return translate('market.promotion.errors.datesInvalid');
  }
  return null;
}

export function isPercentPromotion(type: PromotionType): boolean {
  return type === 'percent_20' || type === 'percent_50';
}

/** The offer a client sees, or null when there is none today. */
export function activePromotion(
  promotion: MarketPromotion | null | undefined,
): MarketPromotion | null {
  return promotion?.is_active ? promotion : null;
}
