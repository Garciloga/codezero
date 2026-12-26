import {users,ORG_A,uuid} from './talent-integrated.mjs';
import {quote,accept} from '../../lib/talent/finance/domain.ts';
export async function prepareOffer(f,app){
 const {db,as,rpc,vacancy,clients}=f;
  for(const stage of ['screening','interview','assessment','shortlisted','offer']){
   const v=(await db.query('select version from talent_applications where id=$1',[app])).rows[0].version;
   await as(users.recruiterA,'select talent_move_application_v1($1,$2,$3,$4)',[app,v,stage,crypto.randomUUID()]);
  }
  const offer=uuid(630),terms={salary_cents:2000000,currency:'MXN',start_date:new Date().toISOString().slice(0,10),expires_at:new Date(Date.now()+86400000).toISOString(),conditions:'Condiciones de QA sujetas a revisión legal',legal_version:'qa-v1'};
  const base={offerId:offer,applicationId:app,requestId:crypto.randomUUID(),expectedVersion:0,termsVersion:0,action:'revise',reason:'QA oferta',terms};
  let o=await rpc('talent07_offer_command',ORG_A,users.recruiterA,base);
  for(const [action,actor] of [['review',users.recruiterA],['authorize',users.ownerA],['publish',users.recruiterA]])o=await rpc('talent07_offer_command',ORG_A,actor,{...base,terms:undefined,expectedVersion:o.version,termsVersion:o.termsVersion,requestId:crypto.randomUUID(),action});
  const project=uuid(640),q=quote({kind:'success',tier:'essential',monthlyFixedSalary:2000000,taxBps:1600});
  const state=accept({quote:q,termsText:'QA contrato',termsVersion:'qa-1',expiresAt:terms.expires_at,status:'sent',work:[],commissions:[],evidence:{}},'qa-hash',users.ownerA,'QA Company',new Date());
  await as(users.ownerA,'select talent_finance_save_v1($1,$2,$3,$4,$5,0,$6,$7,$8,$9,$10)',[ORG_A,project,clients[0].id,vacancy,users.ownerA,state,'qa-hash',crypto.randomUUID(),'qa-create','create'],'service_role');
 return {offer,project,terms};
}
