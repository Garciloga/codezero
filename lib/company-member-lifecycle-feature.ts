import {workspaceSandboxEnabled,workspaceProductionEnabled} from './workspace-sandbox';
/** Production needs an explicit release flag; sandbox retains the isolated QA flow. */
export function companyMemberLifecycleEnabled(env:Record<string,string|undefined>=process.env){
 return workspaceSandboxEnabled(env)||(workspaceProductionEnabled(env)&&env.GARCILOGA_EMPLOYEE_LIFECYCLE_ENABLED==='1');
}
