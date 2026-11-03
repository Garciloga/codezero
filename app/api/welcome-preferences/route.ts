import {createServerSupabase,getServerUser} from '../../../lib/supabase-server';
import {trustedWorkspaceMutation} from '../../../lib/workspace-sandbox';
import {boundedForm} from '../../../lib/bounded-form';
import {supportSession} from '../../../lib/support-session';
const headers={'Cache-Control':'private, no-store'};
export async function GET(){
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401,headers});
 const {data,error}=await (await createServerSupabase()).from('welcome_preferences').select('hidden,completed').eq('user_id',user.id).maybeSingle();
 return Response.json(error?{saved:false}:data??{hidden:false,completed:false},{status:error?503:200,headers});
}
export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL)||await supportSession())return new Response(null,{status:403,headers});
 const {data:{user}}=await getServerUser();if(!user)return new Response(null,{status:401,headers});
 let form:FormData;try{form=await boundedForm(req,1000);}catch{return new Response(null,{status:413,headers});}
 const action=form.get('action');if(!['hide','complete','show'].includes(String(action)))return new Response(null,{status:400,headers});
 // Partial upsert preserves completed progress when hiding or showing the card.
 const {error}=await (await createServerSupabase()).from('welcome_preferences').upsert({user_id:user.id,hidden:action!=='show',...(action==='complete'?{completed:true}:{}),updated_at:new Date().toISOString()},{onConflict:'user_id'});
 return Response.json({saved:!error},{status:error?503:200,headers});
}
