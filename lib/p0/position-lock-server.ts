import {workspaceSandboxEnabled} from '../workspace-sandbox';

/** P0 controls can never run against production database, even with an enabled feature flag. */
export function positionLockEnabled(env:Record<string,string|undefined>=process.env){
 return env.GARCILOGA_P0_POSITION_LOCK==='1'&&workspaceSandboxEnabled(env);
}
