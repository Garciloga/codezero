import {loadBIReport} from '../../../../../lib/business-intelligence/source';
import {handleBIExportRequest} from '../../../../../lib/business-intelligence/http-export.mjs';

export const dynamic='force-dynamic';
// XLSX generation uses node:zlib; fail at build time rather than selecting Edge.
export const runtime='nodejs';
export async function GET(request:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 return handleBIExportRequest(request,organizationId,loadBIReport,process.env);
}
