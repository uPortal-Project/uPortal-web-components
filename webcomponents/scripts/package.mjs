/** Makes the npm packages from build/dist, one for each file, in build/packages. */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGES = {
  'waffle-menu': { description: 'A button that opens a menu of portlets for uPortal' },
  'content-carousel': { description: 'A carousel of portlets, a feed or own slides for uPortal' },
  'esco-content-menu': {
    file: 'esco',
    description: 'A menu and a grid of portlets with favorites for uPortal',
  },
  'user-profile-menu': { description: 'A menu under the name of the user for uPortal' },
  'eyebrow-user-info': { description: 'The user in the page header for uPortal' },
  'content-renderer': {
    file: 'content',
    description: 'The markup of a portlet and a widget from a template for uPortal',
  },
  'dashboard-carousel': {
    file: 'dashboard',
    description: 'The portlets of a region of the layout, in a carousel or a grid, for uPortal',
  },
  'sidebar-nav': { description: 'Topics with links for uPortal' },
};

const root = join(import.meta.dirname, '..');
const dist = join(root, 'build', 'dist');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const repository = 'https://github.com/uPortal-Project/uPortal-web-components';

/** Libraries whose package names its license but does not contain it. */
const NO_FILE = {
  '@handlebars/parser':
    'The package names the ISC license and has no license file. Its source and authors:\nhttps://github.com/handlebars-lang/handlebars-parser',
};

/** The libraries with code in a file, by its source map. */
function librariesIn(map) {
  const { sources } = JSON.parse(readFileSync(map, 'utf8'));
  const names = sources.flatMap((source) => {
    const [, name] = /.*\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(source) ?? [];
    return name ? [name] : [];
  });
  return [...new Set(names)].toSorted((a, b) => a.localeCompare(b));
}

function licenseOf(library) {
  const directory = join(root, 'node_modules', library);
  const manifest = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  const file = readdirSync(directory).find((name) => /^licen[cs]e/i.test(name));
  const text = file ? readFileSync(join(directory, file), 'utf8').trim() : NO_FILE[library];
  if (text === undefined) {
    throw new Error(`${library} has no license file`);
  }
  return `${library} ${manifest.version} (${manifest.license})\n\n${text}\n`;
}

rmSync(join(root, 'build', 'packages'), { recursive: true, force: true });
for (const [name, { file = name, description }] of Object.entries(PACKAGES)) {
  const directory = join(root, 'build', 'packages', name);
  mkdirSync(join(directory, 'dist'), { recursive: true });
  for (const target of [`${file}.js`, `${file}.min.js`]) {
    copyFileSync(join(dist, `${file}.js`), join(directory, 'dist', target));
  }
  copyFileSync(join(dist, `${file}.js.map`), join(directory, 'dist', `${file}.js.map`));
  if (name === 'content-carousel') {
    // Pages written for version 1 load it
    writeFileSync(join(directory, 'dist', 'slick-theme.css'), '/* No longer needed */\n');
  }
  copyFileSync(join(root, '..', 'LICENSE'), join(directory, 'LICENSE'));
  // The pages of the other packages are not in this one
  const readme = readFileSync(join(root, 'docs', `${name}.md`), 'utf8').replaceAll(
    /\]\(([\w-]+\.md(?:#[\w-]+)?)\)/g,
    (_link, page) => `](${repository}/blob/master/webcomponents/docs/${page})`,
  );
  writeFileSync(join(directory, 'README.md'), readme);
  const libraries = librariesIn(join(dist, `${file}.js.map`));
  writeFileSync(
    join(directory, 'THIRD-PARTY-LICENSES.txt'),
    `The files in dist contain code of these libraries.\n\n${libraries.map(licenseOf).join(`\n${'-'.repeat(72)}\n\n`)}`,
  );
  const manifest = {
    name: `@uportal/${name}`,
    version,
    description,
    license: 'Apache-2.0',
    author: 'Apereo <uportal-dev@apereo.org>',
    homepage: `${repository}/blob/master/webcomponents/docs/${name}.md`,
    repository: { type: 'git', url: `git+${repository}.git`, directory: 'webcomponents' },
    bugs: { url: `${repository}/issues` },
    keywords: ['apereo', 'uportal', 'web-components'],
    main: `dist/${file}.js`,
    unpkg: `dist/${file}.min.js`,
    files: ['dist', 'THIRD-PARTY-LICENSES.txt'],
    sideEffects: true,
    publishConfig: { access: 'public' },
  };
  writeFileSync(join(directory, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`@uportal/${name}@${version}: ${libraries.join(', ')}`);
}
