/** A registry answer with these portlets in one category. */
export const registryOf = (...portlets: object[]) => ({
  registry: { categories: [{ name: 'Tools', portlets }] },
});

/** A layout answer with these favorites. */
export const layoutOf = (...favorites: string[]) => ({
  authenticated: 'true',
  layout: {
    globals: { hasFavorites: 'true' },
    favorites: favorites.map((fname) => ({ fname })),
  },
});

/** An ID token with these claims; nobody checks its signature. */
export const tokenOf = (claims: object) => `h.${btoa(JSON.stringify(claims))}.s`;
