import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page, Request, Route } from '@playwright/test';

const ROOT = join(import.meta.dirname, '..', '..');

/** Which build of the components a page loads. */
export type ComponentBuild = 'legacy' | 'lit';

export const USER_INFO = '/uPortal/api/v5-1/userinfo';
export const REGISTRY = '/uPortal/api/v4-3/dlm/portletRegistry.json';
export const LAYOUT = '/uPortal/api/v4-3/dlm/layout.json';
export const FAVORITES = '/uPortal/api/layout';

/** The packages whose file has another name. */
const LEGACY_PACKAGES: Readonly<Record<string, string>> = {
  esco: 'esco-content-menu',
  dashboard: 'dashboard-carousel',
  content: 'content-renderer',
};

/** The script tags of a page that shows a component, for each build. */
const SCRIPTS: Record<ComponentBuild, (bundle: string) => string> = {
  legacy: (bundle) => {
    const directory = LEGACY_PACKAGES[bundle] ?? bundle;
    return `<script src="/legacy/vue/dist/vue.min.js"></script>
            <script src="/legacy/${directory}/dist/${bundle}.min.js" defer></script>`;
  },
  lit: (bundle) => `<script type="module" src="/dist/${bundle}.js"></script>`,
};

/** An answer to a request: a status and body, or a function that may wait. */
export interface Answer {
  status?: number;
  json?: unknown;
  body?: string;
  contentType?: string;
  headers?: Record<string, string>;
}
type Responder = Answer | ((request: Request) => Answer | Promise<Answer>);

export interface PortalPage {
  /** The body markup. */
  html: string;
  /** The bundle that defines the elements: waffle-menu, content-carousel or esco. */
  bundle: string;
  lang?: string;
  css?: string;
  /** More markup for the head. */
  head?: string;
  /** Replaces the script tags of the build. */
  scripts?: string;
}

const base64Url = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** An ID token like the portal's userinfo endpoint returns; the components never verify it. */
export function idToken(claims: Record<string, unknown> = {}): string {
  const payload = { sub: 'student', name: 'Sam Student', ...claims };
  return `${base64Url({ alg: 'HS256' })}.${base64Url(payload)}.c2lnbmF0dXJl`;
}

export const TOKEN = idToken();

/**
 * A portal at http://portal.test, answered in the browser's network layer: the page, the component
 * bundles from disk, and the REST APIs the test sets with {@link on}. Other requests get a 404.
 */
export class Portal {
  readonly #requests: Request[] = [];
  readonly #routes = new Map<string, Responder>();
  readonly #page: Page;
  readonly #build: ComponentBuild;
  #html = '';

  constructor(page: Page, build: ComponentBuild) {
    this.#page = page;
    this.#build = build;
    this.on('GET', USER_INFO, { body: TOKEN, contentType: 'application/jwt' });
  }

  async start(): Promise<void> {
    await this.#page.route('**/*', (route) => this.#handle(route));
  }

  /** Answers a method and path (without its query); a later call replaces an earlier one. */
  on(method: string, path: string, responder: Responder): this {
    this.#routes.set(`${method} ${path}`, responder);
    return this;
  }

  /** The requests to a path, in order. */
  requestsTo(path: string): Request[] {
    return this.#requests.filter((request) => new URL(request.url()).pathname === path);
  }

  /** Opens a page with the markup and the script tags of the build under test. */
  async open({
    html,
    bundle,
    lang = 'en',
    css = '',
    head = '',
    scripts,
  }: PortalPage): Promise<void> {
    this.#html = `<!doctype html>
            <html lang="${lang}">
                <head>
                    <meta charset="utf-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1">
                    ${head}
                    <title>uPortal</title>
                    <style>body { font-family: sans-serif; margin: 0; } ${css}</style>
                </head>
                <body>${scripts ?? SCRIPTS[this.#build](bundle)}${html}</body>
            </html>`;
    await this.#page.goto('/uPortal/f/home/normal/render.uP');
  }

  async #handle(route: Route): Promise<void> {
    const request = route.request();
    const { pathname, hostname } = new URL(request.url());
    if (hostname === 'portal.test' && request.resourceType() === 'document') {
      const known = pathname.endsWith('render.uP');
      await route.fulfill({
        contentType: 'text/html',
        body: known ? this.#html : `<title>${pathname}</title><h1>${pathname}</h1>`,
      });
      return;
    }
    const file = /^\/(legacy|dist)\/([\w./-]+)$/.exec(pathname);
    if (file && !pathname.includes('..')) {
      await route.fulfill({
        contentType: pathname.endsWith('.js') ? 'text/javascript' : 'text/css',
        body: readFileSync(join(ROOT, 'build', file[1] ?? '', file[2] ?? '')),
      });
      return;
    }
    if (/\.(png|jpg)$/.test(pathname)) {
      await route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#357"/></svg>',
      });
      return;
    }
    this.#requests.push(request);
    const responder = this.#routes.get(`${request.method()} ${pathname}`);
    if (responder === undefined) {
      await route.fulfill({ status: 404, body: '' });
      return;
    }
    const answer = typeof responder === 'function' ? await responder(request) : responder;
    await route
      .fulfill({
        status: answer.status ?? 200,
        headers: {
          ...answer.headers,
          'content-type': answer.contentType ?? 'application/json',
        },
        body: answer.json === undefined ? (answer.body ?? '') : JSON.stringify(answer.json),
      })
      // The page may have aborted the request or gone away meanwhile
      .catch(() => undefined);
  }
}

/** A promise with its resolver, to hold an answer until the test lets it go. */
export function gate(): { opened: Promise<void>; open: () => void } {
  let open = () => {};
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { opened, open: () => open() };
}
