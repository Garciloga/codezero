/** Safety flags for the operations release (CRM, imports, seats, retention, reports, beta).
 * Off unless explicitly enabled after the migration is applied and verified. */
export const operationsEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_OPERATIONS_ENABLED==='1';
export const closedBetaEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_CLOSED_BETA==='1';
