/** A portlet as the portal's registry API returns it. */
export interface Portlet {
  fname: string;
  title: string;
  [key: string]: unknown;
}

let nextId = 1;

/** A published portlet; `parameters` are the values of its publishing parameters. */
export function portlet(
  fname: string,
  title: string,
  parameters: Record<string, string> = {},
  rest: Record<string, unknown> = {},
): Portlet {
  return {
    id: nextId++,
    fname,
    title,
    name: title,
    description: `${title} description`,
    state: 'PUBLISHED',
    typeId: 7,
    keywords: [],
    parameters: Object.fromEntries(
      Object.entries(parameters).map(([name, value]) => [name, { name, value, description: '' }]),
    ),
    ...rest,
  };
}

/** The registry of categories, nested as the portal nests them under "All categories". */
export function registry(categories: Record<string, Portlet[]>): unknown {
  return {
    registry: {
      categories: [
        {
          id: 'local.1',
          name: 'All categories',
          description: 'All channel categories',
          portlets: [],
          subcategories: Object.entries(categories).map(([name, portlets], index) => ({
            id: `local.${index + 10}`,
            name,
            description: `${name} portlets`,
            portlets,
            subcategories: [],
          })),
        },
      ],
    },
  };
}
