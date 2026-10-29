import {workspaceSandboxEnabled} from '../workspace-sandbox.ts';
import type {EvolutionFront} from './evolution-registry.ts';

/** Single opt-in boundary for still-in-development Evolution capabilities.
 * Never activates production; environmental checks include exact sandbox DB
 * origin, CODEZERO_ENVIRONMENT and VERCEL_ENV, not a single boolean flag.
 * The database must separately re-check permissions/RLS for every request.
 */
const FLAGS={
  F1:'GARCILOGA_EVOLUTION_SKILLPROOF',
  F2:'GARCILOGA_EVOLUTION_CAREER_GPS',
  F4:'GARCILOGA_EVOLUTION_IMPORT_PREVIEW',
} as const;
export function evolutionFeatureEnabled(front:EvolutionFront,
  env:Record<string,string|undefined>=process.env):boolean{
  if(!env||!workspaceSandboxEnabled(env))return false;
  if(front!=='F1'&&front!=='F2'&&front!=='F4')return false;
  return env[FLAGS[front]]==='1';
}
/** Deliberate non-activation for analytics, future modules and Prisma. */
export function evolutionFutureDisabled(front:EvolutionFront):boolean{
  return front==='F3'||front==='F5'||front==='F6';
}
