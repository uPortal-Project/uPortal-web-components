import { vi } from 'vite-plus/test';

/** Gives a test without a browser the address of a page. */
export function stubPageAddress(
  address = 'https://portal.test/uPortal/f/home',
  base = address,
): void {
  vi.stubGlobal('document', { baseURI: new URL(base, address).href });
  const { origin } = new URL(address);
  vi.stubGlobal('location', { origin });
  vi.spyOn(URL, 'createObjectURL').mockReturnValue(`blob:${origin}/1`);
}
