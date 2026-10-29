import {personalReportResponse} from '../../../lib/orbit-report';
import {readOwnOrbitReport} from '../../../lib/orbit-report-server';
import {localeContext,translationForLocale} from '../../../lib/localization/server';
export const dynamic='force-dynamic';
// XLSX uses node:zlib and must never run in an Edge runtime.
export const runtime='nodejs';
export async function GET(request:Request){
 // Language is resolved from the signed-in session/cookie, never from caller
 // query parameters; exporting does not change the personal-data entitlement.
 const {locale}=await localeContext();
 const t=await translationForLocale(locale);
 return personalReportResponse(new URL(request.url),readOwnOrbitReport,t);
}
