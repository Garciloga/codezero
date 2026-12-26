import {assetLinks} from '../../../lib/app-store-links';
/** Lote 7.4 · served only once GARCILOGA_ANDROID_SHA256 holds the Play App Signing fingerprint. */
export function GET(){
 const body=assetLinks();
 if(!body)return new Response(null,{status:404});
 return Response.json(body,{headers:{'Cache-Control':'public, max-age=3600'}});
}
