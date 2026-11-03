import 'server-only';
import {createServerSupabase} from '../../supabase-server';
import {requireTalent} from '../server/authz';
import {TalentError,talentErrorFromDb} from '../core/index.ts';
import {consumeRateLimit} from '../../rate-limit';
import {talentOperations} from './server';
import type {HttpDependencies} from './http.ts';
import type {Command} from './commands.ts';
import {executeCommand} from './executor.ts';

export const operationsEnabled=()=>process.env.TALENT_ENABLED==='1'&&process.env.TALENT_OPERATIONS_SCHEMA_APPROVED==='proposal-v1';
function checked<T>(r:{data:T|null;error:{message:string;code?:string}|null}):NonNullable<T>{
 if(r.error&&['42P01','42703','42883','PGRST202','PGRST204','PGRST205'].includes(r.error.code??''))throw new TalentError('TALENT_PREFLIGHT');
 if(r.error)throw new TalentError(r.error.code==='23505'?'TALENT_IDEMPOTENCY_CONFLICT':talentErrorFromDb(r.error.message));
 if(r.data===null||r.data===undefined)throw new TalentError('TALENT_NOT_FOUND');return r.data as NonNullable<T>;
}
export function workspaceDependencies():HttpDependencies {
 return {
  enabled:operationsEnabled,
  authorize:(org,write)=>requireTalent(org,write?'vacancies.write':'vacancies.read','talent.pipeline'),
  consume:async actor=>(await consumeRateLimit('talent02:'+actor,120,60)).allowed,
  async read(org,client){
   const db=await createServerSupabase();
   // Explicit cap and truncation flag; no silent assumption of a complete dataset.
   const results=await Promise.all([
    db.from('talent_clients').select('id,name,crm_account_id,crm_contact_id,status').eq('organization_id',org).order('id').limit(101),
    db.from('talent02_crm_accounts').select('id,name,stage,next_step,next_step_at').eq('organization_id',org).order('id').limit(101),
    db.from('talent02_crm_contacts').select('id,account_id,full_name').eq('organization_id',org).order('id').limit(1001),
    db.from('talent02_permissions').select('account_id,can_operate,can_authorize').eq('organization_id',org),
   ]);
   const clients=checked(results[0]),accountRows=checked(results[1]),contacts=checked(results[2]),permissions=checked(results[3]);
   const accounts=accountRows.map(a=>({...a,crm_contacts:contacts.filter(c=>c.account_id===a.id),
    can_operate:permissions.find(p=>p.account_id===a.id)?.can_operate===true,
    can_authorize:permissions.find(p=>p.account_id===a.id)?.can_authorize===true}));
   if(!client)return {clients:clients.slice(0,100),accounts:accounts.slice(0,100),vacancies:[],briefs:[],candidates:[],applications:[],audit:[],activities:[],truncated:clients.length>100||accounts.length>100||contacts.length>1000};
   const selected=checked<{id:string;crm_account_id:string}>(await db.from('talent_clients').select('id,crm_account_id').eq('organization_id',org).eq('id',client).single());
   const vacancies=checked(await db.from('talent_vacancies').select('*').eq('organization_id',org).eq('client_id',client).order('id').limit(101));
   const ids=vacancies.slice(0,100).map(v=>v.id);
   const [briefs,applications,candidates,audit,activities]=await Promise.all([
    ids.length?db.from('talent02_briefs').select('*').eq('organization_id',org).in('vacancy_id',ids):Promise.resolve({data:[],error:null}),
    ids.length?db.from('talent_applications').select('id,vacancy_id,candidate_id,stage,version').eq('organization_id',org).in('vacancy_id',ids).order('id').limit(101):Promise.resolve({data:[],error:null}),
    db.from('talent02_candidate_scope').select('candidate_id,full_name').eq('organization_id',org).eq('client_id',client).order('candidate_id').limit(101),
    db.from('talent02_audit').select('id,entity_id,entity,action,summary,occurred_at').eq('organization_id',org).eq('client_id',client).order('id',{ascending:false}).limit(101),
    db.from('crm_activities').select('id,kind,body,created_at').eq('account_id',selected.crm_account_id).order('created_at',{ascending:false}).limit(101),
   ]);
   const rows={briefs:checked(briefs),applications:checked(applications),candidates:checked(candidates),audit:checked(audit),activities:checked(activities)};
   return {clients:clients.slice(0,100),accounts:accounts.slice(0,100),vacancies:vacancies.slice(0,100),
    ...Object.fromEntries(Object.entries(rows).map(([key,value])=>[key,value.slice(0,100)])),
    truncated:clients.length>100||accounts.length>100||contacts.length>1000||vacancies.length>100||Object.values(rows).some(v=>v.length>100)};
  },
  async execute(org,command:Command){
   const db=await createServerSupabase();
   return executeCommand(org,command,{
    rpc:async(name,args)=>checked(await db.rpc(name,args)),
    apply:async(scope,vacancy,candidate)=>(await talentOperations()).apply(scope,vacancy,candidate),
    move:async(scope,input)=>(await talentOperations()).move(scope,input),
   });
  },
 };
}
