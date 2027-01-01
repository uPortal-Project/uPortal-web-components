import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test as base, type Page } from '@playwright/test';
import type axe from 'axe-core';
import { Portal, type ComponentBuild } from './portal';

export interface BuildOptions {
  /** The build under test, set by the Playwright project. */
  componentBuild: ComponentBuild;
}

export const test = base.extend<BuildOptions & { portal: Portal }>({
  componentBuild: ['lit', { option: true }],
  portal: async ({ page, componentBuild }, use) => {
    const portal = new Portal(page, componentBuild);
    await portal.start();
    await use(portal);
  },
});

export { expect } from '@playwright/test';

const axeSource = readFileSync(
  createRequire(import.meta.url).resolve('axe-core/axe.min.js'),
  'utf8',
);

/** Runs axe-core (WCAG 2.2 A and AA, and best practices) on an element, shadow roots included. */
export async function axeViolations(page: Page, selector: string): Promise<string[]> {
  await page.evaluate(axeSource);
  return page.evaluate(async (target) => {
    const { axe: runner } = globalThis as unknown as { axe: typeof axe };
    const results = await runner.run(target, {
      runOnly: {
        type: 'tag',
        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
      },
      // A lone component is not a page: it has no landmarks or main heading of its own
      rules: {
        region: { enabled: false },
        'page-has-heading-one': { enabled: false },
        'landmark-one-main': { enabled: false },
      },
    });
    return results.violations.map(
      ({ id, help, nodes }) =>
        `${id}: ${help} (${nodes.map((node) => node.target.join(' ')).join(', ')})`,
    );
  }, selector);
}
