import 'server-only';
import {notFound, redirect} from 'next/navigation';
import {getServerUser} from '../../../supabase-server';
import {resolveBusinessContext} from '../server/context';
import {loadModule, loadMembers} from '../server/queries';
import {Shell} from './shell';
import {QualityView, HealthView, TalentView, ProcessView, VoiceView, ServicesView} from './views';
import type {Capability} from '../domain/contract';
const VIEWS = {quality: QualityView, health: HealthView, talent: TalentView, process: ProcessView, voice: VoiceView, services: ServicesView};
/** Minimum capability to open each module page (server-enforced; RLS limits rows again). */
const ACCESS: Record<keyof typeof VIEWS, Capability> = {quality: 'quality.appeal', health: 'bi.read', talent: 'talent.self', process: 'bi.read', voice: 'voice.submit', services: 'services.request'};
export async function renderModule(org: string, module: string, status?: string) {
 if (!Object.hasOwn(VIEWS, module)) notFound();
 const {data: {user}} = await getServerUser(); if (!user) redirect('/login');
 const r = await resolveBusinessContext(org); if (!r) notFound();
 const key = module as keyof typeof VIEWS;
 if (!r.ctx.capabilities.includes(ACCESS[key])) notFound();
 const View = VIEWS[key];
 let data, members;
 try { [data, members] = await Promise.all([loadModule(r.supabase, org, module), loadMembers(r.supabase, org)]); }
 catch { return <Shell org={org} orgName={r.organizationName} active={module}><p role="alert">Los datos no están disponibles. No se muestran cifras sustitutas.</p></Shell>; }
 return <Shell org={org} orgName={r.organizationName} active={module} status={status}><View org={org} data={data} caps={r.ctx.capabilities} members={members} actorId={r.ctx.actorId}/></Shell>;
}
