/** Elements whose content is text up to their end tag. */
const TEXT_ELEMENTS = /^(?:style|script|textarea|title|xmp|iframe|noembed|noframes|plaintext)$/;

/** The elements of a drawing and of a formula that have HTML in them. */
const HTML_IN = {
  svg: /^(?:foreignobject|desc|title)$/,
  math: /^(?:annotation-xml|mi|mo|mn|ms|mtext)$/,
};

/** Tags of HTML that end the drawing they are in. */
const ENDS_DRAWING =
  /^(?:b|big|blockquote|body|br|center|code|dd|div|dl|dt|em|embed|h[1-6]|head|hr|i|img|li|listing|menu|meta|nobr|ol|p|pre|ruby|s|small|span|strong|strike|sub|sup|table|tt|u|ul|var|\/p|\/br)$/;

/** Attributes that a value can add to a tag: none has an address, or says what the tag does. */
const ADDED_ATTRIBUTES =
  /^\s*(?:(?:checked|selected|disabled|readonly|required|multiple|open|reversed|class|title|role|lang|dir|tabindex|placeholder|(?:aria|data)-[-\w]+)(?:="[^"<>]*")?(?:\s+|$))*$/i;

export type Position =
  | 'text'
  /** After `<`, or in the name of a tag. */
  | 'name'
  /** In a tag, between attributes or in the name of one. */
  | 'tag'
  /** After the `=` of an attribute, or in a value without quotes. */
  | 'value'
  | '"'
  | "'"
  | 'comment'
  /** In an element whose content is text. */
  | 'raw';

/**
 * Follows where the end of a growing text of HTML is, by the rules of the HTML standard for a
 * tokenizer. The pieces can end anywhere, also in a tag.
 */
export class HtmlPosition {
  at: Position = 'text';
  /** The name of the tag, and then of the element whose content is text. */
  name = '';
  /** Whether a form of the template is open. */
  isInForm = false;
  /**
   * The open `<svg>` and `<math>`, in which no element has only text, and the name of
   * each element in it that has HTML in it again.
   */
  #open: string[] = [];
  /** In a tag, whether an attribute has a name but no value yet, and whether a `/` came last. */
  #hasName = false;
  #isClosed = false;
  /** The attributes of a `<font>`, without their values. */
  #attributes = '';
  /** The last characters, for the end of a comment or of an element with text. */
  #last = '';

  read(text: string): void {
    for (const character of text) {
      this.#next(character);
    }
  }

  #next(character: string): void {
    const isSpace = /[\t\n\f\r ]/.test(character);
    switch (this.at) {
      case 'text':
        if (character === '<') {
          this.at = 'name';
          this.name = '';
        }
        break;
      case 'name':
        this.#nextOfName(character, isSpace);
        break;
      case 'tag':
        if (character === '>') {
          this.#endTag();
        } else if (character === '=' && this.#hasName) {
          this.at = 'value';
          this.#last = '';
          this.#hasName = false;
        } else if (!isSpace) {
          // Also a `=` can start a name
          this.#hasName = character !== '/';
        }
        this.#isClosed = character === '/';
        if (this.name === 'font' && this.#attributes.length < 1000) {
          this.#attributes += character;
        }
        break;
      case 'value':
        if (character === '>') {
          this.#endTag();
        } else if (this.#last === '' && (character === '"' || character === "'")) {
          this.at = character;
        } else if (!isSpace) {
          this.#last = character;
        } else if (this.#last !== '') {
          this.at = 'tag';
        }
        break;
      case '"':
      case "'":
        if (character === this.at) {
          this.at = 'tag';
        }
        break;
      case 'comment':
        this.#last = (this.#last + character).slice(-4);
        // `<!-->` and `<!--->` are whole comments, and one that does not start with `--` ends with `>`
        if (
          character === '>' &&
          (!this.name.startsWith('!--') || /^-?>$|--!?>$/.test(this.#last))
        ) {
          this.at = 'text';
        }
        break;
      case 'raw':
        this.#last = (this.#last + character).slice(-(this.name.length + 3)).toLowerCase();
        if ((isSpace || /[/>]/.test(character)) && this.#last.startsWith(`</${this.name}`)) {
          this.name = `/${this.name}`;
          this.#startAttributes(character);
          if (character === '>') {
            this.#endTag();
          }
        }
        break;
    }
  }

  #nextOfName(character: string, isSpace: boolean): void {
    if (this.name === '' && !/[a-z/!?]/i.test(character)) {
      // A `<` that is only a character
      this.at = character === '<' ? 'name' : 'text';
    } else if (this.name === '/' && !/[a-z]/i.test(character)) {
      // `</>` is nothing, and `</` before another character starts a comment
      this.at = character === '>' ? 'text' : 'comment';
    } else if (/^[!?]/.test(this.name)) {
      this.name += character;
      if (character === '>') {
        this.at = 'text';
      } else if (this.name === '!--' || !'!--'.startsWith(this.name)) {
        this.at = 'comment';
        this.#last = '';
      }
    } else if (character === '>') {
      this.#endTag();
    } else if (isSpace || (character === '/' && this.name !== '')) {
      this.#startAttributes(character);
    } else {
      // No name that counts is longer
      if (this.name.length < 20) {
        this.name += character.toLowerCase();
      }
    }
  }

  #startAttributes(character: string): void {
    this.at = 'tag';
    this.#hasName = false;
    this.#isClosed = character === '/';
    this.#attributes = '';
  }

  #endTag(): void {
    const { name } = this;
    const isClosed = this.at === 'tag' && this.#isClosed;
    if (/^\/?form$/.test(name)) {
      this.isInForm = name === 'form';
    }
    const inner = this.#open.at(-1);
    const isDrawing = inner === 'svg' || inner === 'math';
    if (name === 'svg' || name === 'math') {
      if (!isClosed) {
        this.#open.push(name);
      }
    } else if (name === '/svg' || name === '/math') {
      const at = this.#open.lastIndexOf(name.slice(1));
      this.#open.splice(at === -1 ? this.#open.length : at);
    } else if (isDrawing && HTML_IN[inner].test(name)) {
      if (!isClosed) {
        this.#open.push(name);
      }
    } else if (name === `/${inner}`) {
      this.#open.pop();
    } else if (
      isDrawing &&
      (ENDS_DRAWING.test(name) ||
        (name === 'font' && /(?:^|[^-\w])(?:color|face|size)(?![-\w])/i.test(this.#attributes)))
    ) {
      while (/^(?:svg|math)$/.test(this.#open.at(-1) ?? '')) {
        this.#open.pop();
      }
    }
    this.at = !isDrawing && TEXT_ELEMENTS.test(name) ? 'raw' : 'text';
    this.#last = '';
    this.#isClosed = false;
  }
}

const escape = (value: string, characters: RegExp) =>
  value.replaceAll(characters, (character) => `&#${character.charCodeAt(0)};`);

/**
 * What a value of a template becomes so that it stays where it is. In a text it can be markup, for
 * `clean`; elsewhere it cannot end the attribute, tag, comment or element that it is in.
 */
export function placeValue(
  value: string,
  { at, name }: Readonly<HtmlPosition>,
  clean: (markup: string) => string,
): string {
  switch (at) {
    case 'text':
      return value.includes('<') ? clean(value) : value;
    case '"':
    case "'":
      return escape(value, /["'<>]/g);
    case 'comment':
      return value.replaceAll('>', '');
    case 'raw':
      return /^(?:textarea|title)$/.test(name)
        ? escape(value, /["'<>]/g)
        : value.replaceAll('<', '');
    case 'tag':
      if (ADDED_ATTRIBUTES.test(value)) {
        return value;
      }
      break;
    default:
  }
  return escape(value, /[\s"'<>=`/]/g);
}
