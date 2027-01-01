import type { Page } from '@playwright/test';
import { FAVORITES, idToken, LAYOUT, REGISTRY, USER_INFO, type Portal } from './portal';
import { portlet, registry, type Portlet } from './registry';

/** uPortal-start's "admin-dashboard" portlet definition. */
export const DASHBOARD = `
    <esco-content-grid portlet-api-url="${REGISTRY}?category=Administration">
        <h1 slot="header-left">Administrator Dashboard</h1>
    </esco-content-grid>`;

export const cache = portlet('cache-manager', 'Cache Manager', { iconUrl: '/icons/cache.png' });
export const permissions = portlet('permissionsadmin', 'Permissions', {
  iconUrl: '/icons/permissions.png',
});
export const statistics = portlet('statistics', 'Statistics', {
  alternativeMaximizedLink: 'https://statistics.example.edu/',
});
export const calendar = portlet('calendar', 'Calendar', { escoMenuOrder: '1' });

export const PORTLETS = registry({
  Administration: [statistics, permissions, cache],
  Tools: [calendar, cache],
});

/** The layout API's answer for a user with these favorites, in this order. */
export const layoutWith = (...favorites: Portlet[]) => ({
  user: 'student',
  authenticated: 'true',
  layout: {
    globals: { hasFavorites: favorites.length > 0 ? 'true' : 'false' },
    favorites: [
      {
        _objectType: 'folder',
        name: 'Favorites',
        content: favorites.map(({ fname, title }) => ({
          _objectType: 'portlet',
          fname,
          title,
        })),
      },
    ],
  },
});

export const ORGANIZATIONS = '/organizations';
export const TOKEN_WITH_ORGANIZATIONS = idToken({
  name: 'Sam Student',
  picture: '/people/sam.png',
  ESCOSIREN: ['100', '200'],
  ESCOSIRENCourant: ['200'],
});

/** A portal with four portlets and the given favorites. */
export function withPortlets(portal: Portal, ...favorites: Portlet[]): Portal {
  return portal
    .on('GET', REGISTRY, { json: PORTLETS })
    .on('GET', LAYOUT, { json: layoutWith(...favorites) })
    .on('POST', FAVORITES, { json: { status: 'ok' } })
    .on('GET', USER_INFO, { body: TOKEN_WITH_ORGANIZATIONS })
    .on('GET', ORGANIZATIONS, {
      json: {
        100: { id: '100', displayName: 'North School', otherAttributes: {} },
        200: {
          id: '200',
          displayName: 'South School',
          otherAttributes: { ESCOStructureLogo: ['/logos/south.png'] },
        },
      },
    });
}

/** The portlets' titles in an element, in document order. */
export const titles = (page: Page, element = 'esco-content-grid') =>
  page.locator(`${element} .portlet-card-title`);

/** Selects the card of a portlet, which has the fname as a class in the Vue 2 bundles. */
export const ofPortlet = (fname: string) => `:is(.${fname}, [data-fname="${fname}"])`;
