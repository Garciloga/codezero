/** Safety feature flag: false unless explicitly enabled after DB and RBAC verification. */
export const internalCenterEnabled=()=>process.env.GARCILOGA_INTERNAL_CENTER_ENABLED==='1';
