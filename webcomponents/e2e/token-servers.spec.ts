import { readFileSync } from 'node:fs';
import { createServer, type RequestListener, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { PORTLETS } from './support/esco';
import { REGISTRY, TOKEN, USER_INFO } from './support/portal';
import { expect, test } from './support/test';

const SCRIPT = readFileSync(join(import.meta.dirname, '..', 'build', 'dist', 'waffle-menu.js'));
const servers: Server[] = [];

/** Real servers: a browser does not follow a redirect to an answer that a test made up. */
async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test.afterEach(() => {
  for (const server of servers.splice(0)) {
    server.close();
    server.closeAllConnections();
  }
});

test('the ID token stays behind when the portal redirects to another origin', async ({ page }) => {
  const received: (string | undefined)[] = [];
  const other = await serve((request, response) => {
    if (request.method !== 'OPTIONS') {
      received.push(request.headers.authorization);
    }
    response.writeHead(200, {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'authorization, content-type',
      'content-type': 'application/json',
    });
    response.end(JSON.stringify(PORTLETS));
  });
  const atPortal: (string | undefined)[] = [];
  const portal = await serve(({ url, headers }, response) => {
    if (url === REGISTRY) {
      atPortal.push(headers.authorization);
      response.writeHead(302, { location: `${other}/apps` }).end();
    } else if (url === USER_INFO) {
      response.end(TOKEN);
    } else if (url === '/waffle-menu.js') {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(SCRIPT);
    } else {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(
        '<!doctype html><script type="module" src="/waffle-menu.js"></script><waffle-menu></waffle-menu>',
      );
    }
  });
  await page.goto(portal);
  await page.getByRole('button', { name: 'Waffle Menu' }).click();
  await expect(page.getByRole('link', { name: 'Permissions' })).toBeVisible();
  expect(atPortal).toEqual([`Bearer ${TOKEN}`]);
  expect(received).toEqual([undefined]);
});

const OTHER_VARIABLE = (other: string) => `<script>var origin = '${other}';</script>`;
const quoted = (html: string) => html.replaceAll('&', '&amp;').replaceAll('"', '&quot;');

for (const [name, sends, isFrame, headers] of [
  ['an ordinary page', true, false, {}],
  ['a frame without an address', true, true, {}],
  ['a sandboxed page', false, false, { 'content-security-policy': 'sandbox allow-scripts' }],
] as const) {
  for (const hasVariable of [false, true]) {
    test(`${name} ${sends ? 'sends the ID token to its own origin alone' : 'keeps the ID token'}${
      hasVariable ? ', also with a variable called origin' : ''
    }`, async ({ page }) => {
      const received: Record<string, string | undefined> = {};
      const listener =
        (server: string): RequestListener =>
        ({ url, method, headers: sent }, response) => {
          response.setHeader('access-control-allow-origin', '*');
          response.setHeader('access-control-allow-headers', 'authorization, content-type');
          if (url === REGISTRY) {
            if (method !== 'OPTIONS') {
              received[server] = sent.authorization ?? 'none';
            }
            response.end(JSON.stringify(PORTLETS));
          } else if (url === USER_INFO) {
            response.end(TOKEN);
          } else if (url === '/waffle-menu.js') {
            response.writeHead(200, { 'content-type': 'text/javascript' }).end(SCRIPT);
          } else {
            response.writeHead(200, { 'content-type': 'text/html', ...headers }).end(html);
          }
        };
      const other = await serve(listener('other'));
      const content = `${hasVariable ? OTHER_VARIABLE(other) : ''}
        <script src="/waffle-menu.js" defer></script>
        <waffle-menu></waffle-menu><waffle-menu url="${other}${REGISTRY}"></waffle-menu>`;
      const html = `<!doctype html>${isFrame ? `<iframe srcdoc="${quoted(content)}"></iframe>` : content}`;
      await page.goto(await serve(listener('own')));
      await expect
        .poll(() => received)
        .toEqual({ own: sends ? `Bearer ${TOKEN}` : 'none', other: 'none' });
    });
  }
}
