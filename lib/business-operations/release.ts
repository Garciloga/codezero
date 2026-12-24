import 'server-only';
/**
 * Global release switch of the business modules, for deciding whether to show a link. In production a closed
 * module answers 404, so its link must not be offered. Per-organization entitlement is still enforced by opsContext().
 */
export function businessModuleReleased(product:'operations'|'intelligence',env:Record<string,string|undefined>=process.env){
 if(env.VERCEL_ENV!=='production')return true;
 return (product==='operations'?env.GARCILOGA_BUSINESS_OPERATIONS_ENABLED:env.GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED)==='1';
}
