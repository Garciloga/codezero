import {createAdminSupabase} from '../../../../../lib/admin';
import {mobileJson,reply} from '../../../../../lib/mobile-api';
import {workspaceUser} from '../../../../../lib/workspace-server';
import {mobileToolboxPaused} from '../../../../../lib/mobile-release';
import {parseStudyEvents} from '../../../../../lib/mobile-study';
export const dynamic='force-dynamic';
export async function POST(req:Request){
 if(mobileToolboxPaused())return reply({error:'NOT_AVAILABLE'},404);
 const r=await mobileJson(req,'mobile-study-state',120,300000);if('error' in r)return r.error;
 if(!r.body||typeof r.body!=='object'||Array.isArray(r.body))return reply({error:'INVALID_EVENTS'},400);
 if(Object.keys(r.body).sort().join(',')!=='accountId,events'||r.body.accountId!==r.session.user.id)return reply({error:'ACCOUNT_CHANGED'},403);
 const events=parseStudyEvents(r.body.events);if(!events)return reply({error:'INVALID_EVENTS'},400);
 const saved=await createAdminSupabase().rpc('mobile_study_apply',{p_actor:r.session.user.id,p_events:events});
 if(saved.error)return reply({error:saved.error.message?.includes('REQUEST_CONFLICT')?'REQUEST_CONFLICT':'STATE_UNAVAILABLE'},saved.error.message?.includes('REQUEST_CONFLICT')?409:503);
 const snapshot=await r.session.supabase.rpc('mobile_study_snapshot');if(snapshot.error)return reply({error:'STATE_UNAVAILABLE'},503);
 return reply({results:saved.data,account:snapshot.data});
}
/** Full retained history is paginated; caching the latest page never deletes older records. */
export async function GET(req:Request){
 if(mobileToolboxPaused())return reply({error:'NOT_AVAILABLE'},404);
 const session=await workspaceUser();if(!session)return reply({error:'UNAUTHENTICATED'},401);
 const params=new URL(req.url).searchParams,before=params.get('before'),kind=params.get('kind')??'reflection';
 if(!['reflection','checkpoint'].includes(kind)||(before!==null&&!/^[1-9]\d{0,14}$/.test(before)))return reply({error:'INVALID_PAGE'},400);
 let query=session.supabase.from('mobile_study_journal').select('id,sequence,kind,scope,day,occurred_at,body,outcome').eq('user_id',session.user.id).eq('kind',kind).order('sequence',{ascending:false}).limit(100);
 if(before)query=query.lt('sequence',Number(before));
 const {data,error}=await query;if(error)return reply({error:'STATE_UNAVAILABLE'},503);
 return reply({records:data,nextBefore:data?.length===100?data[data.length-1].sequence:null});
}
