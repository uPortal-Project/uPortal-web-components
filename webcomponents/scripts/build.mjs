/** Builds each component into one file of its own, build/dist/<name>.js. */
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// By its file, because Windows cannot start npx like this
const vp = join(root, 'node_modules', 'vite-plus', 'bin', 'vp');
const names = [
  'waffle-menu',
  'content-carousel',
  'esco',
  'user-profile-menu',
  'eyebrow-user-info',
  'sidebar-nav',
  'content',
  'dashboard',
];
rmSync(join(root, 'build', 'dist'), { recursive: true, force: true });

// One after the other: Vite refuses two builds of one project at the same time
for (const COMPONENT of names) {
  const { status } = spawnSync(process.execPath, [vp, 'build'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, COMPONENT },
  });
  if (status !== 0) {
    process.exit(status ?? 1);
  }
}
