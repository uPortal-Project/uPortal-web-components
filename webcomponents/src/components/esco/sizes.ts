/** The size classes that elements and cards have, from the width they get. */
export const SCREEN_SIZES = ['large', 'medium', 'small', 'smaller'] as const;
export const CARD_SIZES = [...SCREEN_SIZES, 'custom'] as const;

export type ScreenSize = (typeof SCREEN_SIZES)[number];
export type CardSize = (typeof CARD_SIZES)[number];

export function screenSize(width: number): ScreenSize {
  if (width < 480) {
    return 'smaller';
  }
  if (width < 768) {
    return 'small';
  }
  return width < 1680 ? 'medium' : 'large';
}

/** The size of the favorites' cards, smaller than the grid's for the same width. */
export function favoritesSize(parent: ScreenSize, width: number): ScreenSize {
  if (parent === 'smaller' || width < 660) {
    return 'smaller';
  }
  if (parent === 'small' || width < 1280) {
    return 'small';
  }
  return parent === 'medium' || width < 1680 ? 'medium' : 'large';
}

export function isSmall(size: string): boolean {
  return size === 'small' || size === 'smaller';
}
