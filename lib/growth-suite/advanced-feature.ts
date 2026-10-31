import {workspaceEnabled} from '../workspace-sandbox.ts';
/** Explicit two-stage rollout. Remains off until migration + RLS isolation gates are verified. */
export function growthAdvancedEnabled(env:NodeJS.ProcessEnv=process.env){
 return env.CODEZERO_GROWTH_ADVANCED==='1'&&workspaceEnabled(env);
}
