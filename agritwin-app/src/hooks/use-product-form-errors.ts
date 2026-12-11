import { useRef, useState } from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';

import type {
  MarketProductField,
  MarketProductFieldErrors,
} from '@/utils/marketProductForm';

/**
 * The field errors of the product form, and the scroll that brings them into
 * view: a message the user cannot see is a message the user never reads.
 */
export function useProductFormErrors() {
  const [errors, setErrors] = useState<MarketProductFieldErrors>({});
  const scrollRef = useRef<ScrollView>(null);
  // Positions inside the scroll view, read from onLayout.
  const cardY = useRef(0);
  const fieldsY = useRef(0);
  const photosY = useRef(0);

  const scrollTo = (y: number) =>
    scrollRef.current?.scrollTo({ y: Math.max(0, y - 16), animated: true });

  /** Shows every wrong field and scrolls up to the first one. */
  const showErrors = (next: MarketProductFieldErrors) => {
    setErrors(next);
    const onlyPhoto = Object.keys(next).every((field) => field === 'photos');
    scrollTo(cardY.current + (onlyPhoto ? photosY.current : fieldsY.current));
  };

  /** The user is fixing this field, so its message goes away. */
  const clearError = (field: MarketProductField) =>
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });

  const layoutOf =
    (target: { current: number }) => (event: LayoutChangeEvent) => {
      target.current = event.nativeEvent.layout.y;
    };

  return {
    errors,
    showErrors,
    clearError,
    clearAll: () => setErrors({}),
    /** Brings the alert at the top of the form into view. */
    scrollToTop: () => scrollTo(0),
    scrollRef,
    onCardLayout: layoutOf(cardY),
    onFieldsLayout: layoutOf(fieldsY),
    onPhotosLayout: layoutOf(photosY),
  };
}
