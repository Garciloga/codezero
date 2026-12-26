import {workspaceProductionEnabled} from '../workspace-sandbox.ts';

/** Require a fresh server-verified active owner; no client flag can authorize access. */
export function ownerPrismaShowcaseAllowed(
 env:Record<string,string|undefined>,
 identity:{role:string;status:string}|null,
 ownerVerified:boolean
):boolean {
 return workspaceProductionEnabled(env)&&identity?.status==='active'&&
  identity.role==='owner'&&ownerVerified===true;
}
