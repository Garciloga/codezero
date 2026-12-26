/** Reject encoded Windows path separators before Next.js resolves a page module.
 * A malformed URL such as /pricing%5C must never reach the internal page loader.
 */
export function hasUnsafePathSeparator(pathname: string): boolean {
  return pathname.includes('\\') || /%(?:25)*5c/i.test(pathname);
}
