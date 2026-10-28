import {personalReportResponse} from '../../../lib/orbit-report';
import {readOwnOrbitReport} from '../../../lib/orbit-report-server';
export const dynamic='force-dynamic';
// XLSX uses node:zlib and must never run in an Edge runtime.
export const runtime='nodejs';
export async function GET(request:Request){return personalReportResponse(new URL(request.url),readOwnOrbitReport);}
