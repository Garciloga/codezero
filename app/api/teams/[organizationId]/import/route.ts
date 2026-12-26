import {observeOperation} from "../../../../../lib/operation-observability";
import {NextResponse} from 'next/server';
import {createAdminSupabase} from '../../../../../lib/admin';
import {boundedForm} from '../../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {trustedWorkspaceMutation} from '../../../../../lib/workspace-sandbox';
import {createHash} from 'node:crypto';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {writeSpreadsheet} from '../../../../../lib/spreadsheet-writer.mjs';
import {operationsImportCompany,companyImportContext} from '../../../../../lib/operations-server';
import {readSpreadsheet,SpreadsheetError,SPREADSHEET_LIMITS} from '../../../../../lib/spreadsheet-reader';
import {IMPORT_CHUNK_ROWS,IMPORT_ISSUE_LABELS,previewTeamImport} from '../../../../../lib/team-import';
import {importRowsForChunk,importChunkHash,importChunkRequestId,importChunkReceiptFingerprint} from '../../../../../lib/team-import-batching';
const json=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
/** ENT-IMPORT-01. Preview and commit both re-read the uploaded file: rows from the browser are never trusted. */
async function handlePOST(req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return json({error:'FORBIDDEN'},403);
 const session=await operationsImportCompany(org);if(!session)return json({error:'NOT_FOUND'},404);
 const rate=await consumeRateLimit('team-import:'+session.user.id,40,3600);if(!rate.allowed)return json({error:'RATE_LIMITED'},429);
 let form:FormData;try{form=await boundedForm(req,SPREADSHEET_LIMITS.fileBytes+16000);}catch{return json({error:'TOO_LARGE'},413);}
 const file=form.get('file'),action=String(form.get('action')??'preview');
 if(!(file instanceof File)||file.size===0)return json({error:'MISSING_FILE'},400);
 const fileBytes=Buffer.from(await file.arrayBuffer()),fingerprint=createHash('sha256').update(fileBytes).digest('hex');
 const requestId=String(form.get('request_id')??'');
 let sheet;
 try{sheet=readSpreadsheet(fileBytes);}
 catch(error){return json({error:error instanceof SpreadsheetError?error.message:'COMPANY_DATA_UNAVAILABLE'},error instanceof SpreadsheetError?400:503);}
 const totalChunks=Math.ceil(Math.max(0,sheet.length-1)/IMPORT_CHUNK_ROWS);
 const chunkIndex=Number(form.get('chunk_index'));
 const expectedHash=String(form.get('chunk_hash')??'');
 const chunkId=action==='commit'&&isUuid(requestId)&&Number.isSafeInteger(chunkIndex)&&chunkIndex>=0&&chunkIndex<totalChunks?importChunkRequestId(requestId,chunkIndex):null;
 if(action==='commit'){
  if(!chunkId||!/^[0-9a-f]{64}$/.test(expectedHash))return json({error:'INVALID_CHUNK'},400);
  const admin=createAdminSupabase();
  const previous=await admin.from('company_import_staging').select('id').eq('organization_id',org).eq('actor_id',session.user.id).eq('request_id',chunkId).maybeSingle();
  if(previous.error)return json({error:'STAGING_UNCONFIRMED'},503);
  if(previous.data){
   const receiptFingerprint=importChunkReceiptFingerprint(fingerprint,expectedHash);
   const replay=await admin.rpc('stage_company_import',{p_org:org,p_actor:session.user.id,p_request:chunkId,p_fingerprint:receiptFingerprint,p_file:file.name.slice(0,200),p_rows:[]});
   if(replay.error)return json({error:'IDEMPOTENCY_CONFLICT'},409);
   const count=await admin.from('company_import_rows').select('id',{count:'exact',head:true}).eq('batch_id',replay.data);
   if(count.error||count.count===null)return json({error:'STAGING_UNCONFIRMED'},503);
   return json({batch:replay.data,staged:count.count,chunkIndex,totalChunks,emailsSent:0,replayed:true});
  }
 }
 let preview;
 try{preview=previewTeamImport(sheet,await companyImportContext(org));}
 catch{return json({error:'COMPANY_DATA_UNAVAILABLE'},503);}
 if(action==='errors'){
  const SKIP:Record<string,string>={already_member:'Ya es miembro de la compañía.',already_invited:'Ya tiene una invitación pendiente.',duplicate_in_file:'Correo repetido en el archivo.',former_member:'Trabajó antes en la compañía: recontrátalo desde Recontratación para conservar su historial.'};
  const rows=[['fila','campo','error','explicación'],...preview.issues.map(i=>[String(i.row),i.field,i.code,IMPORT_ISSUE_LABELS[i.code]??'']),...preview.skipped.map(i=>[String(i.row),'correo',i.reason,SKIP[i.reason]??''])];
  return new Response(new Uint8Array(writeSpreadsheet(rows,{maxRows:30001})),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="errores-importacion.xlsx"','Cache-Control':'private, no-store'}});
 }
 if(action==='preview')return json({preview:{...preview,rows:preview.rows.slice(0,50),issues:preview.issues.slice(0,50),skipped:preview.skipped.slice(0,50),totalValid:preview.rows.length,totalIssues:preview.issues.length,totalSkipped:preview.skipped.length,totalChunks,chunkHashes:Array.from({length:totalChunks},(_,i)=>importChunkHash(importRowsForChunk(preview.rows,i)))},ready:preview.rows.length>0});
 if(action!=='commit')return json({error:'INVALID_ACTION'},400);
 const rows=importRowsForChunk(preview.rows,chunkIndex);
 if(importChunkHash(rows)!==expectedHash)return json({error:'PREVIEW_CHANGED',chunkIndex},409);
 if(!rows.length)return json({batch:null,staged:0,chunkIndex,totalChunks,emailsSent:0});
 const receiptFingerprint=importChunkReceiptFingerprint(fingerprint,expectedHash);
 const {data,error}=await createAdminSupabase().rpc('stage_company_import',{p_org:org,p_actor:session.user.id,p_request:chunkId,p_fingerprint:receiptFingerprint,p_file:file.name.slice(0,200),p_rows:rows});
 if(error)return json({error:error.code==='23505'?'DUPLICATE_PENDING':'STAGING_UNCONFIRMED',chunkIndex},error.code==='23505'?409:503);
 return json({batch:data,staged:rows.length,chunkIndex,totalChunks,emailsSent:0});
}

export const POST=observeOperation("invitation",handlePOST,true);
