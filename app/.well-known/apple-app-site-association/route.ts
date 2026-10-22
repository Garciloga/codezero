import {appleAppSiteAssociation} from '../../../lib/app-store-links';
/** Lote 7.5 · served only once GARCILOGA_APPLE_TEAM_ID is set. Apple requires JSON without an extension. */
export function GET(){
 const body=appleAppSiteAssociation();
 if(!body)return new Response(null,{status:404});
 return Response.json(body,{headers:{'Cache-Control':'public, max-age=3600'}});
}
