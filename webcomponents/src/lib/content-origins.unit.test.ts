import { expect, it, vi } from 'vite-plus/test';
import { stubPageAddress } from '../test-support/page-address';
import { mayShowContent } from './content-origins';

it('allows the page’s own origin, and the others that it names', () => {
  stubPageAddress();
  expect(mayShowContent('/uPortal/a.html')).toBe(true);
  expect(mayShowContent('https://content.example.edu/a')).toBe(false);
  expect(mayShowContent('https://content.example.edu/a', 'https://content.example.edu')).toBe(true);
});

it('names its attribute when an entry is not an origin', () => {
  const logged = vi.spyOn(console, 'error').mockReturnValue();
  stubPageAddress();
  expect(mayShowContent('https://a.example.edu/a', '*')).toBe(false);
  expect(logged.mock.lastCall?.[0]).toContain('content-origins: "*"');
  logged.mockRestore();
});
