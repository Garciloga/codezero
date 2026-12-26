// Retired legacy public Talent preview intake. Historical CRM records remain
// intact; new requests go through employer-authorized private Talent cases.
export const runtime='nodejs';
export async function POST(){
 return Response.json(
  {code:'TALENT_LEGACY_INTAKE_RETIRED',next:'/talent/empresa'},
  {status:410,headers:{'Cache-Control':'no-store'}}
 );
}
