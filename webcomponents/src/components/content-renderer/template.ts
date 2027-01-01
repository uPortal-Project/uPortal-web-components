import * as handlebars from '@handlebars/parser';
import { isObject } from '../../lib/guards';
import { startWork, type Work } from '../../lib/patience';
import { HtmlPosition, placeValue } from './html-position';

/**
 * Fills a Handlebars template. Handlebars itself makes a function of the template, which a page's
 * content security policy can refuse; this reads the same syntax with Handlebars' own parser and
 * walks through it. It has the helpers that every Handlebars has: `if`, `unless`, `each`, `with`,
 * `lookup` and `log`. Partials and decorators need code that registers them, so there are none.
 */

/**
 * What a template may take, so that a wrong one does not stop the page: the length in characters, how
 * deep it goes, how often it repeats, and how many parts it has in all.
 */
export const LIMITS = {
  template: 100_000,
  output: 300_000,
  depth: 50,
  iterations: 5000,
  work: 50_000,
};

export class TemplateError extends Error {
  override name = 'TemplateError';
}

type AstNode = Readonly<Record<string, unknown>> & { readonly type: string };

interface PathNode extends AstNode {
  readonly data: boolean;
  readonly depth: number;
  readonly parts: readonly unknown[];
  readonly original: unknown;
}

/** The variables with an `@` of a block, and those of the blocks around it. */
interface Data {
  readonly values: Readonly<Record<string, unknown>>;
  readonly parent: Data | undefined;
}

interface Scope {
  readonly context: unknown;
  /** The contexts around this one, for `../`. */
  readonly outer: readonly unknown[];
  readonly data: Data;
  /** The names after `as |name|`, the nearest first. */
  readonly names: readonly Readonly<Record<string, unknown>>[];
}

const ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#x27;',
  '`': '&#x60;',
  '=': '&#x3D;',
};

const escapeHtml = (value: string): string =>
  value.replaceAll(/[&<>"'`=]/g, (character) => ESCAPES[character] ?? character);

const BLOCK_HELPERS = new Set(['if', 'unless', 'each', 'with']);
const HELPERS = new Set([...BLOCK_HELPERS, 'lookup', 'log']);

function isNode(value: unknown): value is AstNode {
  return isObject(value) && typeof value['type'] === 'string';
}

function nodesIn(value: unknown): readonly AstNode[] {
  return Array.isArray(value) ? value.filter(isNode) : [];
}

function isPath(node: unknown): node is PathNode {
  return isNode(node) && node.type === 'PathExpression';
}

/** A property that the value has itself, so nothing of a prototype, and no function. */
function own(value: unknown, name: unknown): unknown {
  if (typeof name !== 'string' && typeof name !== 'number' && typeof name !== 'boolean') {
    return undefined;
  }
  const key = String(name);
  if (typeof value === 'string') {
    return key === 'length' ? value.length : /^\d+$/.test(key) ? value[Number(key)] : undefined;
  }
  if (typeof value !== 'object' || value === null || key === '__proto__') {
    return undefined;
  }
  const found: unknown = Object.hasOwn(value, key) ? Reflect.get(value, key) : undefined;
  return typeof found === 'function' ? undefined : found;
}

/** As Handlebars' helpers see it: 0 is not empty, and an array without items is. */
function isEmpty(value: unknown): boolean {
  return (!value && value !== 0) || (Array.isArray(value) && value.length === 0);
}

/** The part of Handlebars' lexer used here, which its types leave out. */
interface Lexer {
  setInput(input: string, options: object): void;
  /** The number of the next token; the last one is EOF. */
  lex(): number;
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- exported, but not in the types
const { parser } = handlebars as unknown as {
  parser: { lexer: Lexer; terminals_: Readonly<Record<number, string>> };
};

/**
 * Refuses deep nesting before the parser sees it, which takes very long for it. The lexer reads the
 * template as the parser will, so nothing in a comment or a text counts, and nothing else is missed.
 */
function checkNesting(template: string): void {
  const { lexer, terminals_: names } = parser;
  // For each open block, the levels it adds: one, and one for each `else if` in it
  const open: number[] = [];
  let depth = 0;
  // As `parse` does without options
  lexer.setInput(template, { syntax: { square: 'string', hash: undefined } });
  for (
    let token = names[lexer.lex()];
    token !== undefined && token !== 'EOF';
    token = names[lexer.lex()]
  ) {
    if (/^OPEN_(?:BLOCK|INVERSE|RAW_BLOCK|PARTIAL_BLOCK)$/.test(token)) {
      open.push(1);
      depth += 1;
    } else if (token === 'OPEN_INVERSE_CHAIN') {
      open.push((open.pop() ?? 0) + 1);
      depth += 1;
    } else if (token === 'OPEN_ENDBLOCK' || token === 'END_RAW_BLOCK') {
      depth -= open.pop() ?? 0;
    } else if (token === 'OPEN_SEXPR' || token === 'OPEN_ARRAY') {
      depth += 1;
    } else if (token === 'CLOSE_SEXPR' || token === 'CLOSE_ARRAY') {
      depth -= 1;
    }
    if (depth > LIMITS.depth) {
      throw new TemplateError(`the template goes more than ${LIMITS.depth} levels deep`);
    }
  }
}

/** Cleans the markup of a value in `{{{ }}}`, which can be in a form of the template. */
export type CleanValue = (markup: string, isInForm: boolean, checkTime: Work) => string;

/** What a part costs besides itself, as `work`. */
const COSTS = { log: 500, clean: 25 };

class Renderer {
  readonly #clean: CleanValue | undefined;
  #work = 0;
  /** One for the whole template. */
  readonly #checkTime: Work;
  readonly #position = new HtmlPosition();
  readonly #cleaned = new Map<string, string>();
  #iterations = 0;
  #length = 0;

  constructor(clean: CleanValue | undefined, checkTime: Work) {
    this.#checkTime = checkTime;
    this.#clean = clean;
  }

  program(program: unknown, scope: Scope): string {
    if (!isNode(program)) {
      return '';
    }
    return nodesIn(program['body'])
      .map((statement) => this.#statement(statement, scope))
      .join('');
  }

  /** Takes the next piece of the text; they come in order. */
  #count(text: string): string {
    this.#length += text.length;
    if (this.#length > LIMITS.output) {
      throw new TemplateError(`the template makes more than ${LIMITS.output} characters`);
    }
    if (this.#clean) {
      this.#position.read(text);
    }
    return text;
  }

  /** The text of a value that is markup. What it opens it cannot leave open for what comes after. */
  #markup(value: unknown): string {
    const text = this.#text(value);
    const clean = this.#clean;
    return this.#count(
      clean ? placeValue(text, this.#position, (markup) => this.#cleanOnce(markup, clean)) : text,
    );
  }

  #cleanOnce(markup: string, clean: CleanValue): string {
    const { isInForm } = this.#position;
    const key = `${isInForm} ${markup}`;
    const known = this.#cleaned.get(key);
    if (known !== undefined) {
      return known;
    }
    this.#step(COSTS.clean);
    const cleaned = clean(markup, isInForm, this.#checkTime);
    this.#cleaned.set(key, cleaned);
    return cleaned;
  }

  /** Counts one part; true, so that it can be in a condition. */
  #step(work = 1): true {
    this.#work += work;
    if (this.#work % 100 === 0) {
      this.#checkTime();
    }
    if (this.#work > LIMITS.work) {
      throw new TemplateError(`the template has more than ${LIMITS.work} parts to fill`);
    }
    return true;
  }

  /** What JavaScript makes of a value in a text. */
  #text(value: unknown, depth = 0): string {
    this.#step();
    if (value === null || value === undefined) {
      return '';
    }
    if (!Array.isArray(value)) {
      // oxlint-disable-next-line typescript/no-base-to-string -- the data is JSON, and this is what Handlebars shows
      return typeof value === 'object' ? '[object Object]' : String(value);
    }
    if (depth > LIMITS.depth) {
      throw new TemplateError(`a list goes more than ${LIMITS.depth} levels deep`);
    }
    return this.#limit(Array.from(value, (item) => this.#text(item, depth + 1)).join(','));
  }

  #limit(text: string): string {
    if (text.length > LIMITS.output) {
      throw new TemplateError(`the template makes more than ${LIMITS.output} characters`);
    }
    return text;
  }

  #statement(node: AstNode, scope: Scope): string {
    this.#step();
    switch (node.type) {
      case 'ContentStatement':
        return this.#count(this.#text(node['value']));
      case 'CommentStatement':
        return '';
      case 'MustacheStatement': {
        const value = this.#call(node, scope);
        return node['escaped'] === false
          ? this.#markup(value)
          : this.#count(escapeHtml(this.#text(value)));
      }
      case 'BlockStatement':
        return this.#block(node, scope);
      default:
        // Partials and decorators
        throw new TemplateError(`the template has a ${node.type}, which is not supported`);
    }
  }

  /** The path of a call; `{{"a b"}}` and `{{12}}` are paths too. */
  #pathOf(node: AstNode): PathNode {
    const { path } = node;
    if (isPath(path)) {
      return path;
    }
    if (isNode(path) && 'original' in path) {
      return {
        type: 'PathExpression',
        data: false,
        depth: 0,
        parts: [String(path['original'])],
        original: path['original'],
      };
    }
    throw new TemplateError('the template calls something that has no name');
  }

  #isHelper(path: PathNode, scope: Scope, hasParams: boolean): boolean {
    const [name] = path.parts;
    return (
      path.parts.length === 1 &&
      !path.data &&
      path.depth === 0 &&
      typeof name === 'string' &&
      HELPERS.has(name) &&
      !/^\.|^this\b/.test(String(path.original)) &&
      (hasParams || !scope.names.some((names) => Object.hasOwn(names, name)))
    );
  }

  /** The value of `{{path}}`, `{{helper a b}}` or `(helper a b)`. */
  #call(node: AstNode, scope: Scope): unknown {
    const path = this.#pathOf(node);
    const args = nodesIn(node['params']).map((param) => this.#expression(param, scope));
    if (this.#isHelper(path, scope, args.length > 0)) {
      if (path.parts[0] === 'lookup') {
        return args[0] ? own(args[0], args[1]) : args[0];
      }
      if (path.parts[0] === 'log') {
        this.#step(COSTS.log);
        console.info(...args);
      }
      return undefined;
    }
    if (args.length > 0 || isNode(node['hash'])) {
      throw new TemplateError(`the template calls "${String(path.original)}", which is no helper`);
    }
    return this.#path(path, scope);
  }

  #expression(node: AstNode, scope: Scope): unknown {
    this.#step();
    switch (node.type) {
      case 'PathExpression':
        return isPath(node) ? this.#path(node, scope) : undefined;
      case 'SubExpression':
        return this.#call(node, scope);
      case 'StringLiteral':
      case 'NumberLiteral':
      case 'BooleanLiteral':
        return node['value'];
      case 'NullLiteral':
        return null;
      case 'UndefinedLiteral':
        return undefined;
      default:
        throw new TemplateError(`the template has a ${node.type}, which is not supported`);
    }
  }

  #path({ data, depth, parts, original }: PathNode, scope: Scope): unknown {
    const [first, ...rest] = parts;
    let value: unknown;
    if (data) {
      let frame: Data | undefined = scope.data;
      for (let level = 0; level < depth; level++) {
        frame = frame?.parent;
      }
      value = own(frame?.values, first);
    } else {
      const isScoped = /^\.|^this\b/.test(String(original));
      const names =
        depth === 0 && !isScoped && typeof first === 'string'
          ? scope.names.find((known) => Object.hasOwn(known, first))
          : undefined;
      const context = names ?? (depth === 0 ? scope.context : scope.outer[depth - 1]);
      value = first === undefined ? context : own(context, first);
    }
    for (const part of rest) {
      this.#step();
      value = own(value, part);
    }
    return value;
  }

  #block(node: AstNode, scope: Scope): string {
    const path = this.#pathOf(node);
    const { program, inverse } = node;
    const params = nodesIn(node['params']);
    const otherwise = () => this.program(inverse, scope);
    if (!this.#isHelper(path, scope, params.length > 0)) {
      const value = this.#call(node, scope);
      // {{#name}} is for true, an array or an object, as in Mustache
      if (value === true) {
        return this.program(program, scope);
      }
      if (value === false || value === null || value === undefined) {
        return otherwise();
      }
      return Array.isArray(value)
        ? this.#each(node, value, scope)
        : this.program(program, this.#enter(scope, value, this.#names(node, [])));
    }
    const name = String(path.parts[0]);
    if (!BLOCK_HELPERS.has(name)) {
      return this.#markup(this.#call(node, scope));
    }
    if (params.length !== 1 || params[0] === undefined) {
      throw new TemplateError(`#${name} takes one value`);
    }
    const value = this.#expression(params[0], scope);
    if (name === 'each') {
      return this.#each(node, value, scope);
    }
    if (name === 'with') {
      return isEmpty(value)
        ? otherwise()
        : this.program(program, this.#enter(scope, value, this.#names(node, [value])));
    }
    const includesZero = nodesIn(isNode(node['hash']) ? node['hash']['pairs'] : []).some(
      (pair) =>
        this.#step() &&
        pair['key'] === 'includeZero' &&
        isNode(pair['value']) &&
        this.#expression(pair['value'], scope),
    );
    const holds = includesZero ? !isEmpty(value) : Boolean(value) && !isEmpty(value);
    return holds === (name === 'if') ? this.program(program, scope) : otherwise();
  }

  #each(node: AstNode, value: unknown, scope: Scope): string {
    // A key of an array is a number
    const keys: (string | number)[] = Array.isArray(value)
      ? Array.from(value.keys()).filter((index) => index in value)
      : isObject(value)
        ? Object.keys(value)
        : [];
    if (keys.length === 0) {
      return this.program(node['inverse'], scope);
    }
    return keys
      .map((key, index) => {
        this.#iterations += 1;
        if (this.#iterations > LIMITS.iterations) {
          throw new TemplateError(`the template repeats more than ${LIMITS.iterations} times`);
        }
        const item = own(value, key);
        const data = {
          key,
          index: typeof key === 'number' ? key : index,
          first: key === 0 || (typeof key === 'string' && index === 0),
          last: index === keys.length - 1,
        };
        return this.program(
          node['program'],
          this.#enter(scope, item, this.#names(node, [item, key]), data),
        );
      })
      .join('');
  }

  /** The values for the names of a block: `as |item index|`. */
  #names(node: AstNode, values: readonly unknown[]): Readonly<Record<string, unknown>> {
    const { program } = node;
    const names: unknown = isNode(program) ? program['blockParams'] : undefined;
    return Object.fromEntries(
      (Array.isArray(names) ? names : []).map((name, index) => {
        this.#step();
        return [String(name), values[index]];
      }),
    );
  }

  #enter(
    scope: Scope,
    context: unknown,
    names: Readonly<Record<string, unknown>>,
    values?: Readonly<Record<string, unknown>>,
  ): Scope {
    return {
      ...scope,
      context,
      // `../` skips a block with the same context, as Handlebars does
      outer: context === scope.context ? scope.outer : [scope.context, ...scope.outer],
      // Only `each` has variables of its own for `@../`
      data: values
        ? { values: { ...scope.data.values, ...values }, parent: scope.data }
        : scope.data,
      names: Object.keys(names).length === 0 ? scope.names : [names, ...scope.names],
    };
  }
}

/**
 * The text that a template makes of a context. `clean` gets each value that the template takes as
 * markup. Throws a {@link TemplateError} when it cannot.
 */
export function renderTemplate(
  template: string,
  context: Readonly<Record<string, unknown>>,
  clean?: CleanValue,
  checkTime = startWork(),
): string {
  if (template.length > LIMITS.template) {
    throw new TemplateError(`the template has more than ${LIMITS.template} characters`);
  }
  let program: unknown;
  try {
    checkNesting(template);
    program = handlebars.parse(template);
  } catch (error) {
    if (error instanceof TemplateError) {
      throw error;
    }
    throw new TemplateError(`the template is not one of Handlebars: ${String(error)}`);
  }
  return new Renderer(clean, checkTime).program(program, {
    context,
    outer: [],
    data: { values: { root: context }, parent: undefined },
    names: [],
  });
}
