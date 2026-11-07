import {NextResponse} from 'next/server';
import {operationsStaff} from '../../../../../lib/operations-server';
import {supportSession} from '../../../../../lib/support-session';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {syncApolloSavedRecords} from '../../../../../lib/nara/sales/apollo-sync-server';
export const runtime='nodejs';
export const maxDuration=60;
export async function POST(req:Request){
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return new Response(null,{status:404});
 const limit=await consumeRateLimit('apollo-owner-sync:'+staff.user.id,4,3600);
 if(!limit.allowed)return new Response(null,{status:429});
 const key=process.env.GARCILOGA_APOLLO_API_KEY;
 if(process.env.GARCILOGA_APOLLO_SYNC_ENABLED!=='1'||!key)
  return NextResponse.redirect(new URL('/admin/nara-sales?apollo=unconfigured',req.url),303);
 try{
  const r=await syncApolloSavedRecords(staff.user.id,key);
  const imported=r.accounts.created+r.contacts.created;
  const params=new URLSearchParams({apollo:'ok',created:String(imported)});
  return NextResponse.redirect(new URL('/admin/nara-sales?'+params.toString(),req.url),303);
 }catch{
  return NextResponse.redirect(new URL('/admin/nara-sales?apollo=failed',req.url),303);
 }
}
