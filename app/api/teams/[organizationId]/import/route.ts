import {observeOperation} from "../../../../../lib/operation-observability";
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {deliverCompanyInvitation} from '../../../../../lib/company-invitation-delivery';
import {operationsCompany,companyImportContext} from '../../../../../lib/operations-server';
import {readSpreadsheet,SpreadsheetError,SPREADSHEET_LIMITS} from '../../../../../lib/spreadsheet-reader';
import {previewTeamImport,importReady} from '../../../../../lib/team-import';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
/** ENT-IMPORT-01. Preview and commit both re-read the uploaded file: rows from the browser are never trusted. */
async function handlePOST(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return json({error:'FORBIDDEN'},403);
 const session=await operationsCompany(org);if(!session)return json({error:'NOT_FOUND'},404);
 const rate=await consumeRateLimit('team-import:'+session.user.id,20,3600);if(!rate.allowed)return json({error:'RATE_LIMITED'},429);
 let form:FormData;try{form=await boundedForm(req,SPREADSHEET_LIMITS.fileBytes+16000);}catch{return json({error:'TOO_LARGE'},413);}
 const file=form.get('file'),action=String(form.get('action')??'preview');
 if(!(file instanceof File)||file.size===0)return json({error:'MISSING_FILE'},400);
 let preview;
 try{preview=previewTeamImport(readSpreadsheet(Buffer.from(await file.arrayBuffer())),await companyImportContext(org));}
 catch(error){return json({error:error instanceof SpreadsheetError?error.message:'COMPANY_DATA_UNAVAILABLE'},error instanceof SpreadsheetError?400:503);}
 if(action==='preview')return json({preview,ready:importReady(preview)});
 if(action!=='commit')return json({error:'INVALID_ACTION'},400);
 if(!importReady(preview))return json({preview,ready:false,error:'NOT_READY'},409);
 const {data,error}=await createAdminSupabase().rpc('import_company_invitations',{p_org:org,p_actor:session.user.id,p_file:file.name.slice(0,200),p_rows:preview.rows});
 if(error){const code=['SEAT_LIMIT','UNKNOWN_TEAM','INVALID_MANAGER','ALREADY_MEMBER','INVITATION_EXISTS','NO_ACTIVE_CONTRACT'].find(c=>error.message?.includes(c))??'IMPORT_FAILED';return json({error:code},409);}
 const created=(data??[]) as {email:string;invitation:string}[];
 // Mail delivery is rate limited per sender; the rest stay prepared for retry from the invite page.
 let queued=0;for(const row of created)if(await deliverCompanyInvitation(row.invitation,session.user.id)==='queued')queued++;
 return json({created:created.length,queued,prepared:created.length-queued});
}

export const POST=observeOperation("invitation",handlePOST,true);
