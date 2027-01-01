/**
 * Downloads the Vue 2 bundles that these components replace, for the contract tests
 * (e2e/*.contract.spec.ts), into build/legacy. They are test fixtures and never dependencies.
 * Each package has one pinned version and checksum.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const PACKAGES = [
  {
    name: 'vue',
    version: '2.7.16',
    integrity:
      'sha512-4gCtFXaAA3zYZdTp5s4Hl2sozuySsgz4jy1EnpBHNfpMa9dK1ZCG7viqBPCwXtmgc8nHqUsAu3G4gtmXkkY3Sw==',
  },
  {
    name: '@uportal/waffle-menu',
    version: '1.40.1',
    integrity:
      'sha512-0Bs5olgTMkaN7uqZn7WPOGKfxUEbuPO/kk7WZQ0omNrRRsJTiDS8wpNJP7mj3pNIZI8kDvempcTTPUZPlN9/mA==',
  },
  {
    name: '@uportal/content-carousel',
    version: '1.40.1',
    integrity:
      'sha512-xFVP/jKT5fG6SxumSiKbuHlr8WpIJStLuycki6kLW9/Mk0eWFBGJmD1/H7HbOFdlo+Y3M08afpsM08oWQtA2jg==',
  },
  {
    name: '@uportal/esco-content-menu',
    version: '1.40.1',
    integrity:
      'sha512-gCqAg1QuEs0XNZltj1yVZQaM+QC4ItrMET9FU+o3eZNd2EPsDcCTVGCuG0ldp1J9MHk1oELZpzw9n/htoXlEZg==',
  },
  {
    name: '@uportal/user-profile-menu',
    version: '1.40.1',
    integrity:
      'sha512-L54+x0W+IpDyoRgtcFmUG9tUpycpVLivvXTD2j6WaDeZmM+mtE5vNrrCh+R5C+3HGiUhCNI4ijTDrq4Xq/LokA==',
  },
  {
    name: '@uportal/eyebrow-user-info',
    version: '1.40.1',
    integrity:
      'sha512-3Pu1jnhZcohpSmlZZPmJ6zY3l0tECJ7gWpmchpb2/R7ymKEpqdMR5TccnPbzOI50I1ic7mQJTZ6xkytvIsd2xA==',
  },
  {
    name: '@uportal/sidebar-nav',
    version: '1.40.1',
    integrity:
      'sha512-0DaXRB8MWakBKJ1RlOqfpELm1TAKocFcKBEf9g3GB5qMOSyjb2IwXQQiewC3EVLy47IJtQ2oBMro1oxASaE2EQ==',
  },
  {
    name: '@uportal/dashboard-carousel',
    version: '1.40.1',
    integrity:
      'sha512-1kPP5cJoToJKiqwnruLbfeV1MqDwLP9xKmHPugE9gh6GJlSSOUW7LwESMNKERzvUJ+3jXS3Zx+ebgwT5LGhErQ==',
  },
  {
    name: '@uportal/content-renderer',
    version: '1.40.1',
    integrity:
      'sha512-h4vhTUn2O3jjGnIxhy4RvAeEssEL6OTLXpn6LQtozuCe8yR6lS83u8I36BDhpkNU7man8GuUi96zqeFoypSrzA==',
  },
];

const target = join(import.meta.dirname, '..', 'build', 'legacy');
rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });

for (const { name, version, integrity } of PACKAGES) {
  const file = execFileSync('npm', ['pack', '--silent', `${name}@${version}`], {
    cwd: target,
    encoding: 'utf8',
  }).trim();
  const tarball = join(target, file);
  const actual = `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`;
  if (actual !== integrity) {
    throw new Error(`${name}@${version} has checksum ${actual}, expected ${integrity}`);
  }
  const directory = join(target, name.replace('@uportal/', ''));
  mkdirSync(directory);
  execFileSync('tar', ['xzf', tarball, '-C', directory, '--strip-components=1']);
  rmSync(tarball);
  console.log(`${name}@${version}`);
}
