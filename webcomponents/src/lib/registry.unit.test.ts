import { describe, expect, it } from 'vite-plus/test';
import { parameter, portletLink, readRegistry } from './registry';

const mail = { id: 1, fname: 'mail', title: 'Mail', parameters: { iconUrl: { value: '/m.png' } } };
const map = { id: 'm', fname: 'map', title: 'Map' };

describe('readRegistry', () => {
  it('reads nested categories, each portlet once with all its categories', () => {
    const portlets = readRegistry({
      registry: {
        categories: [
          { name: 'Tools', portlets: [mail], subcategories: [{ name: 'Places', portlets: [map] }] },
          { name: 'Daily', portlets: [mail] },
        ],
      },
    });
    expect(portlets.map(({ fname, categories }) => [fname, categories])).toEqual([
      ['mail', ['Tools', 'Daily']],
      ['map', ['Places']],
    ]);
  });

  it('reads one category without the registry around it', () => {
    expect(readRegistry({ portlets: [map] })[0]?.categories).toEqual([]);
  });

  it('names a portlet without a title by its fname', () => {
    expect(readRegistry({ portlets: [{ fname: 'x' }] })[0]?.title).toBe('x');
  });

  it('leaves out what is not a portlet, and refuses what is not a registry', () => {
    expect(
      readRegistry({
        registry: {
          categories: ['x', { portlets: [null, {}, { fname: 'a', parameters: { b: 1 } }] }],
        },
      }).map(({ fname }) => fname),
    ).toEqual(['a']);
    expect(() => readRegistry('nope')).toThrow(TypeError);
    expect(() => readRegistry([])).toThrow(TypeError);
  });
});

describe('portletLink', () => {
  const [portlet] = readRegistry({ portlets: [mail] });

  it('leads to the portlet in the portal', () => {
    expect(portletLink(portlet!, '/p/')).toEqual({
      href: '/p/mail',
      target: '_self',
      rel: undefined,
    });
    expect(parameter(portlet!, 'iconUrl')).toBe('/m.png');
  });

  it('leads to an alternative address in a new tab, if it is a link', () => {
    const [first, second] = ['https://a.example/', 'javascript:void 0'].map((value) =>
      portletLink(
        { fname: 'a', title: 'A', parameters: { alternativeMaximizedLink: { value } } },
        '/p/',
      ),
    );
    expect(first).toEqual({
      href: 'https://a.example/',
      target: '_blank',
      rel: 'noopener noreferrer',
    });
    expect(second?.href).toBe('/p/a');
    expect(portletLink({ fname: '../a b', title: 'A' }, '/p/').href).toBe('/p/..%2Fa%20b');
  });
});
