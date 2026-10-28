import {personalReportResponse} from '../../../lib/orbit-report';
import {readOwnOrbitReport} from '../../../lib/orbit-report-server';
export const dynamic='force-dynamic';
export async function GET(request:Request){return personalReportResponse(new URL(request.url),readOwnOrbitReport);}
