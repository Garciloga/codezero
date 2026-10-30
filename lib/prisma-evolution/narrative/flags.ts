/** Dependency-free flag so navigation can show the link without loading server modules. */
export function prismaSeasonsFlag(env: Record<string,string|undefined> = process.env) {
  return env.CODEZERO_PRISMA_SEASONS === '1';
}
