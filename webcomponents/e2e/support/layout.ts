/** Parts of the layout API's answer. Without imports, so that the browser tests can use them. */
export interface Card {
  fname: string;
  name: string;
  [key: string]: unknown;
}

export const card = (fname: string, name: string, more: object = {}): Card => ({
  _objectType: 'portlet',
  fname,
  name,
  title: name,
  url: `/uPortal/api/v4-3/portlet/${fname}.html`,
  lifecycleState: 'PUBLISHED',
  parameters: {},
  ...more,
});

/** The layout API's answer with a folder of cards for each name, in the region of the dashboard. */
export const layoutOf = (folders: Record<string, Card[]>, region = 'dashboard') => ({
  layout: {
    regions: [
      { name: 'footer', folders: [] },
      {
        name: region,
        folders: Object.entries(folders).map(([name, content]) => ({ name, content })),
      },
    ],
  },
});
