import {loadBIReport} from '../../../../../lib/business-intelligence/source';
import {handleBIExportRequest} from '../../../../../lib/business-intelligence/http-export.mjs';

export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 return handleBIExportRequest(request,organizationId,loadBIReport,process.env);
}
