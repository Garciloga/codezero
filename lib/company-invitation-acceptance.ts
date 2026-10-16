/** Reject ambiguous or uploaded fields before invoking an invitation RPC. */
export function readCompanyInvitationAcceptance(form:FormData):
 {invitation_id:string,display_name:string}|null {
 const fields=new Map<string,string>();
 for(const [key,value] of form.entries()){
  if(!['invitation_id','display_name'].includes(key)||fields.has(key)||typeof value!=='string')return null;
  fields.set(key,value);
 }
 if(fields.size!==2)return null;
 const invite=fields.get('invitation_id')??'';
 const name=(fields.get('display_name')??'').trim();
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(invite)
 || !name || name.length>120 || Array.from(name).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127))return null;
 return {invitation_id:invite,display_name:name};
}
