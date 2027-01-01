import { noChange, type ElementPart } from 'lit';
import { directive, Directive } from 'lit/directive.js';

/**
 * Sets CSS properties of an element, as `<div ${styles({ color })}>`. An undefined value removes the
 * property. Unlike Lit's styleMap it never writes a `style` attribute, which a page's content
 * security policy can refuse.
 */
class StylesDirective extends Directive {
  render(_values: Readonly<Record<string, string | undefined>>): typeof noChange {
    return noChange;
  }

  override update(
    { element }: ElementPart,
    [values]: [Readonly<Record<string, string | undefined>>],
  ): typeof noChange {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- HTML and SVG elements have a style
    const { style } = element as Element & ElementCSSInlineStyle;
    for (const [name, value] of Object.entries(values)) {
      style.setProperty(name, value ?? '');
    }
    return this.render(values);
  }
}

export const styles = directive(StylesDirective);
