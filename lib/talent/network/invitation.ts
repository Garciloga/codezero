import {createHash} from 'node:crypto';
/** Token de invitación: solo se guarda su hash. */
export function invitationHash(token:string){return createHash('sha256').update(String(token)).digest('hex');}
export function validInvitationToken(token:unknown):token is string{return typeof token==='string'&&/^[A-Za-z0-9_-]{32}$/.test(token);}
export function invitationUsable(row:{status:string;invitation_expires_at:string|null}|null,now=new Date()){
 return !!row&&row.status==='invited'&&!!row.invitation_expires_at&&Date.parse(row.invitation_expires_at)>now.getTime();
}
