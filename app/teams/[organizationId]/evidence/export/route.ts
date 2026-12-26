import {isUuid} from '../../../../../lib/workspace-sandbox';
import {loadCompetencyMatrix} from '../../../../../lib/validated-evidence-server';
import {matrixCsv} from '../../../../../lib/validated-evidence';
export const dynamic='force-dynamic';
/** B3.4: CSV export of the competency matrix with validated evidence, for managers only. */
export async function GET(_req:Request,{params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;if(!isUuid(org))return new Response(null,{status:404});
 const data=await loadCompetencyMatrix(org).catch(()=>null);if(!data)return new Response(null,{status:404});
 return new Response('﻿'+matrixCsv(data.rows),{headers:{'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="competencias-validadas-${new Date().toISOString().slice(0,10)}.csv"`,'Cache-Control':'private, no-store'}});
}
