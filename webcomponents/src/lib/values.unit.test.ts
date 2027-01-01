import { describe, expect, it } from 'vite-plus/test';
import { getPath } from './get-path';
import { listIn, textIn } from './guards';
import { choice, data, defaults, flag, number, text, type DefaultedProperty } from './properties';

describe('getPath', () => {
  const organization = { attributes: { logo: ['/a.png'] }, name: 'North' };

  it('reads keys and list items', () => {
    expect(getPath(organization, 'attributes.logo[0]')).toBe('/a.png');
    expect(getPath(organization, 'name')).toBe('North');
    expect(getPath(['x'], '[0]')).toBe('x');
  });

  it('is undefined where there is nothing', () => {
    expect(getPath(organization, 'attributes.logo[1]')).toBeUndefined();
    expect(getPath(organization, 'other.logo[0]')).toBeUndefined();
    expect(getPath(organization, 'name.first')).toBeUndefined();
    expect(getPath(organization, 'constructor')).toBeUndefined();
    expect(getPath(null, 'name')).toBeUndefined();
  });
});

describe('guards', () => {
  it('read a text or a list, and nothing else', () => {
    expect([textIn('a'), textIn(''), textIn(1)]).toEqual(['a', undefined, undefined]);
    expect([listIn([1]), listIn('a')]).toEqual([[1], []]);
  });
});

describe('properties', () => {
  const read = (property: DefaultedProperty<unknown>, value: string | null) => {
    const { converter } = property;
    return typeof converter === 'object' ? converter.fromAttribute?.(value) : undefined;
  };

  it('reads a boolean attribute as false only when it says so', () => {
    expect(['', 'true', 'debug', 'false'].map((value) => read(flag('debug'), value))).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });

  it('goes back to the default without an attribute or with a bad number', () => {
    expect(read(flag('slider', true), null)).toBe(true);
    expect(read(text('url', '/a'), null)).toBe('/a');
    expect(read(number('length', 50), '20')).toBe(20);
    expect(read(number('length', 50), 'long')).toBe(50);
  });

  it('keeps the default for a choice it does not know', () => {
    const size = choice('size', ['small', 'large'], 'small');
    expect(read(size, 'large')).toBe('large');
    expect(read(size, 'huge')).toBe('small');
  });

  it('lists the defaults', () => {
    expect(defaults({ a: text('a', 'x'), b: data(1), c: { state: true } })).toEqual({
      a: 'x',
      b: 1,
    });
  });
});
