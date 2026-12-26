import 'server-only';
import type {createAdminSupabase} from './admin';
/** Lecturas de kudos para una persona YA validada como miembro activo. Falla cerrado: null si algo no se pudo leer. */
type Admin=ReturnType<typeof createAdminSupabase>;
type Row={id:string;sender_id:string;recipient_id:string;skill:string;message:string|null;created_at:string;shared_at:string|null;hidden_at:string|null;deleted_at:string|null;reported_at:string|null;report_reason:string|null;resolved_at:string|null};
export type KudosCard={id:string;from:string;to:string;skill:string;message:string;createdAt:string;shared:boolean;hidden:boolean;reported:boolean;resolved:boolean};
export type ReportCard=KudosCard&{reason:string;reportedAt:string;deleted:boolean};
export type KudosView={people:{id:string;name:string}[];received:KudosCard[];hidden:KudosCard[];sent:KudosCard[];team:KudosCard[];reports:ReportCard[];sentToday:number};
const COLUMNS='id,sender_id,recipient_id,skill,message,created_at,shared_at,hidden_at,deleted_at,reported_at,report_reason,resolved_at';
const mxDay=(d:Date)=>d.toLocaleDateString('en-CA',{timeZone:'America/Mexico_City'});
export async function loadKudos(admin:Admin,org:string,me:string,role:string,teamIds:string[]):Promise<KudosView|null>{
 const isAdmin=role==='owner'||role==='admin',table=()=>admin.from('orbit_kudos').select(COLUMNS).eq('organization_id',org);
 const [members,consents,mates,received,sent,reports]=await Promise.all([
  admin.from('organization_memberships').select('user_id,display_name,active').eq('organization_id',org).order('display_name').limit(5000),
  admin.from('orbit_skill_endorsement_consent').select('user_id').eq('organization_id',org).eq('enabled',true).limit(5000),
  teamIds.length?admin.from('organization_team_members').select('user_id').eq('organization_id',org).in('team_id',teamIds).limit(2000):Promise.resolve({data:[] as {user_id:string}[],error:null}),
  table().eq('recipient_id',me).is('deleted_at',null).order('created_at',{ascending:false}).limit(100),
  table().eq('sender_id',me).is('deleted_at',null).order('created_at',{ascending:false}).limit(50),
  isAdmin?table().not('reported_at','is',null).is('resolved_at',null).neq('sender_id',me).neq('recipient_id',me).order('reported_at').limit(50):Promise.resolve({data:[] as Row[],error:null}),
 ]);
 if(members.error||consents.error||mates.error||received.error||sent.error||reports.error)return null;
 const names=new Map((members.data??[]).map(m=>[String(m.user_id),String(m.display_name)])),active=new Set((members.data??[]).filter(m=>m.active).map(m=>String(m.user_id)));
 const opted=new Set((consents.data??[]).map(c=>String(c.user_id)));
 // Lo compartido solo se muestra mientras quien lo recibió siga activo y con su consentimiento encendido.
 const mateIds=[...new Set((mates.data??[]).map(m=>String(m.user_id)))].filter(id=>id!==me&&active.has(id)&&opted.has(id));
 const shared=mateIds.length?await table().in('recipient_id',mateIds).not('shared_at','is',null).is('hidden_at',null).is('deleted_at',null).order('shared_at',{ascending:false}).limit(30):{data:[] as Row[],error:null};
 const today=mxDay(new Date()),since=new Date(Date.now()-36*3600000).toISOString();
 const recent=await admin.from('orbit_kudos').select('created_at').eq('sender_id',me).gte('created_at',since).limit(100);
 if(shared.error||recent.error)return null;
 const card=(r:Row):KudosCard=>({id:r.id,from:names.get(r.sender_id)??'—',to:names.get(r.recipient_id)??'—',skill:r.skill,message:r.message??'',createdAt:r.created_at,shared:Boolean(r.shared_at),hidden:Boolean(r.hidden_at),reported:Boolean(r.reported_at),resolved:Boolean(r.resolved_at)});
 const got=((received.data??[]) as Row[]).map(card);
 return {people:[...opted].filter(id=>id!==me&&active.has(id)).map(id=>({id,name:names.get(id)??'—'})).sort((a,b)=>a.name.localeCompare(b.name,'es')),
  received:got.filter(k=>!k.hidden),hidden:got.filter(k=>k.hidden),sent:((sent.data??[]) as Row[]).map(card),team:((shared.data??[]) as Row[]).map(card),
  reports:((reports.data??[]) as Row[]).map(r=>({...card(r),reason:r.report_reason??'',reportedAt:r.reported_at!,deleted:Boolean(r.deleted_at)})),
  sentToday:(recent.data??[]).filter(r=>mxDay(new Date(r.created_at))===today).length};
}
