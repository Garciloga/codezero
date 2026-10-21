import type {BIQuery} from './query.mjs';
import type {BIReport} from './engine.mjs';
export function handleBIExportRequest(
 request:Request,
 organizationId:string,
 loadBIReport:(org:string,query:BIQuery)=>Promise<{report:BIReport;organizationName:string}>,
 env:Record<string,string|undefined>
):Promise<Response>;
