import {operationsHttp} from '../../../../../lib/talent/operations/http';
import {workspaceDependencies} from '../../../../../lib/talent/operations/workspace';
type Context={params:Promise<{organizationId:string}>};
export async function GET(req:Request,context:Context){const {organizationId}=await context.params;return operationsHttp(req,organizationId,workspaceDependencies());}
export async function POST(req:Request,context:Context){const {organizationId}=await context.params;return operationsHttp(req,organizationId,workspaceDependencies());}
