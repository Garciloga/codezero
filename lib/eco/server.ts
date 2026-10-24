import 'server-only';
import {createAdminSupabase} from '../admin';
import {createServerSupabase} from '../supabase-server';
import {workspaceUser} from '../workspace-server';
import {isUuid,workspaceEnabled} from '../workspace-sandbox';
import {ecosystemEnabled,MODULES,planAllows,type ModuleKey} from './ecosystem';

export type EcoItem={id:string;module_key:ModuleKey;kind:string;parent_id:string|null;title:string;summary:string;content:Record<string,unknown>;state:string;version:number;
 audience:string;team_id:string|null;tags:string[];competency_keys:string[];position_keys:string[];prerequisites:string[];owner_id:string|null;review_due:string|null;
 starts_at:string|null;duration_minutes:number|null;capacity:number|null;meeting_url:string|null;updated_at:string;published_at:string|null;submitted_by:string|null;auto_assign:boolean};
export const ITEM_COLUMNS='id,module_key,kind,parent_id,title,summary,content,state,version,audience,team_id,tags,competency_keys,position_keys,prerequisites,owner_id,review_due,starts_at,duration_minutes,capacity,meeting_url,updated_at,published_at,submitted_by,auto_assign';

/**
 * Contexto común del ecosistema. Las personas leen con su propio cliente (RLS + eco_can_view);
 * editoras y responsables también ven borradores vía servicio, siempre después de verificar la membresía.
 * Cada escritura vuelve a verificar al actor en SQL.
 */
export async function ecoContext(org:string){
 if(!ecosystemEnabled()||!workspaceEnabled()||!isUuid(org))return null;
 const session=await workspaceUser();if(!session)return null;
 const admin=createAdminSupabase();
 const [m,o,c,s]=await Promise.all([
  admin.from('organization_memberships').select('role,active,can_brand,member_kind,display_name,learning_position_key').eq('organization_id',org).eq('user_id',session.user.id).maybeSingle(),
  admin.from('organizations').select('id,name,active').eq('id',org).maybeSingle(),
  admin.from('organization_contracts').select('plan_name,active,valid_until').eq('organization_id',org).maybeSingle(),
  admin.from('eco_module_settings').select('module_key,enabled').eq('organization_id',org)]);
 if(m.error||o.error||c.error||s.error)throw Error('ECOSYSTEM_UNAVAILABLE');
 if(!m.data?.active||!o.data?.active)return null;
 const partner=m.data.member_kind==='partner';
 const editor=!partner&&(['owner','admin'].includes(m.data.role)||Boolean(m.data.can_brand));
 const manager=!partner&&['owner','admin','manager','supervisor'].includes(m.data.role);
 const contractOk=Boolean(c.data?.active&&c.data.valid_until&&Date.parse(c.data.valid_until)>Date.now());
 const plan=contractOk?c.data!.plan_name as string:null;
 const flags=new Map((s.data??[]).map(r=>[r.module_key,r.enabled]));
 const modules=MODULES.map(info=>({...info,planOk:planAllows(plan,info.key),enabled:Boolean(flags.get(info.key))&&planAllows(plan,info.key)}));
 return {session,user:session.user,admin,org,organization:o.data,role:m.data.role as string,partner,editor,manager,plan,modules,
  admin_role:!partner&&['owner','admin'].includes(m.data.role),position:m.data.learning_position_key as string|null};
}
export type EcoContext=NonNullable<Awaited<ReturnType<typeof ecoContext>>>;

/** Elementos de un módulo visibles para la persona. Editoras ven también borradores y retirados recientes. */
export async function ecoItems(c:EcoContext,module:ModuleKey,opts:{includeRetired?:boolean}={}){
 const supabase=c.editor?c.admin:await createServerSupabase();
 let q=supabase.from('eco_items').select(ITEM_COLUMNS).eq('organization_id',c.org).eq('module_key',module);
 if(!c.editor)q=q.eq('state','published');else if(!opts.includeRetired)q=q.neq('state','retired');
 const r=await q.order('updated_at',{ascending:false}).limit(500);
 if(r.error)throw Error('ECOSYSTEM_UNAVAILABLE');
 return (r.data??[]) as unknown as EcoItem[];
}
export async function ecoItem(c:EcoContext,id:string){
 if(!isUuid(id))return null;
 const supabase=c.editor?c.admin:await createServerSupabase();
 const r=await supabase.from('eco_items').select(ITEM_COLUMNS).eq('organization_id',c.org).eq('id',id).maybeSingle();
 if(r.error)throw Error('ECOSYSTEM_UNAVAILABLE');
 return (r.data as unknown as EcoItem)??null;
}
export async function ownProgress(c:EcoContext,itemIds:string[]){
 if(!itemIds.length)return new Map<string,{status:string;score:number|null;updated_at:string}>();
 const r=await c.admin.from('eco_progress').select('item_id,status,score,updated_at').eq('user_id',c.user.id).in('item_id',itemIds.slice(0,500));
 if(r.error)throw Error('ECOSYSTEM_UNAVAILABLE');
 return new Map((r.data??[]).map(p=>[p.item_id as string,{status:p.status as string,score:p.score==null?null:Number(p.score),updated_at:p.updated_at as string}]));
}
export async function orgPeople(c:EcoContext){
 const r=await c.admin.from('organization_memberships').select('user_id,display_name,role,member_kind,learning_position_key').eq('organization_id',c.org).eq('active',true).order('display_name').limit(2000);
 if(r.error)throw Error('ECOSYSTEM_UNAVAILABLE');return r.data??[];
}
export async function orgTeams(c:EcoContext){
 const r=await c.admin.from('organization_teams').select('id,name').eq('organization_id',c.org).order('name').limit(500);
 if(r.error)throw Error('ECOSYSTEM_UNAVAILABLE');return r.data??[];
}
export async function orgCredentials(c:EcoContext){
 const r=await c.admin.from('organization_credentials').select('id,name').eq('organization_id',c.org).eq('active',true).order('name').limit(200);
 return r.error?[]:r.data??[];
}
/** Personas que completaron el curso (curso marcado o todas sus lecciones publicadas). */
export async function courseCompleters(c:EcoContext,course:string){
 const all=await c.admin.from('eco_items').select('id,parent_id,kind,state').eq('organization_id',c.org).eq('module_key','studio').eq('state','published').limit(5000);
 if(all.error)return new Set<string>();
 const kids=new Map<string,{id:string;kind:string}[]>();for(const r of all.data??[]){if(!r.parent_id)continue;kids.set(r.parent_id,[...(kids.get(r.parent_id)??[]),r]);}
 const lessons:string[]=[];const walk=(id:string,seen=new Set<string>())=>{for(const k of kids.get(id)??[]){if(seen.has(k.id))continue;seen.add(k.id);if(k.kind==='lesson')lessons.push(k.id);walk(k.id,seen);}};walk(course);
 const p=await c.admin.from('eco_progress').select('item_id,user_id').eq('organization_id',c.org).eq('status','completed').in('item_id',[course,...lessons].slice(0,1000)).limit(50000);
 const by=new Map<string,Set<string>>();for(const r of p.data??[])by.set(r.user_id,(by.get(r.user_id)??new Set()).add(r.item_id));
 return new Set([...by].filter(([,s])=>s.has(course)||(lessons.length>0&&lessons.every(l=>s.has(l)))).map(([u])=>u));
}
