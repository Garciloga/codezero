import 'server-only';
import {createAdminSupabase} from './admin';
import {
 demoResponseEnabled,validDemoResponseToken,applyDemoResponse,visibleDemoTime,
 type DemoResponseChoice,type DemoResponseIntake,
} from './organic-demo-response';

type Admin=ReturnType<typeof createAdminSupabase>;
const FIELDS='id,channel,contact_email,detail,account_id';
async function loadIntake(admin:Admin,intakeId:string){
 const r=await admin.from('crm_lead_intakes').select(FIELDS).eq('id',intakeId).maybeSingle();
 if(r.error)throw Error('DEMO_RESPONSE_READ_FAILED');
 return r.data as (DemoResponseIntake & {account_id:string})|null;
}
export async function readDemoOffer(admin:Admin,id:string,token:string,now=new Date()){
 if(!demoResponseEnabled(process.env))return {status:'disabled' as const};
 const row=await loadIntake(admin,id);
 const secret=process.env.GARCILOGA_DEMO_RESPONSE_SECRET!;
 if(!row||!validDemoResponseToken(row,token,secret,now.getTime()))return {status:'invalid' as const};
 const account=await admin.from('crm_accounts').select('stage').eq('id',row.account_id).maybeSingle();
 if(account.error)throw Error('DEMO_ACCOUNT_READ_FAILED');
 if(!account.data||['won','lost'].includes(account.data.stage))return {status:'invalid' as const};
 return {status:'ready' as const,when:visibleDemoTime(row,now.getTime())!};
}
export async function recordDemoResponse(admin:Admin,id:string,token:string,choice:DemoResponseChoice,now=new Date()){
 if(!demoResponseEnabled(process.env))return 'disabled' as const;
 const row=await loadIntake(admin,id);
 const secret=process.env.GARCILOGA_DEMO_RESPONSE_SECRET!;
 if(!row||!validDemoResponseToken(row,token,secret,now.getTime()))return 'invalid' as const;
 const account=await admin.from('crm_accounts').select('stage').eq('id',row.account_id).maybeSingle();
 if(account.error)throw Error('DEMO_ACCOUNT_READ_FAILED');
 if(!account.data||['won','lost'].includes(account.data.stage))return 'invalid' as const;
 const next=applyDemoResponse(row,choice,now);
 if(!next)return 'invalid' as const;
 // Optimistic concurrency: first answer consumes the token. A re-proposal,
 // cancellation, opt-out, or second answer cannot be overwritten by a stale view.
 const updated=await admin.from('crm_lead_intakes')
  .update({detail:next})
  .eq('id',id)
  .eq('detail',JSON.stringify(row.detail))
  .select('id').maybeSingle();
 if(updated.error)throw Error('DEMO_RESPONSE_WRITE_FAILED');
 return updated.data?.id===id?'recorded' as const:'conflict' as const;
}
