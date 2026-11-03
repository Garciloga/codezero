import 'server-only';
import {createAdminSupabase} from './admin';
import {consumeRateLimit} from './rate-limit';
/** Queue acceptance is not proof of inbox delivery. No Auth account is created here. */
export async function deliverCompanyInvitation(invitation:string,actor:string){
 const admin=createAdminSupabase();
 const {data:row,error}=await admin.from('organization_invitations').select('id,email,organization_id,team_id,created_by,expires_at,accepted_at,revoked_at,email_status,email_started_at').eq('id',invitation).single();
 if(error||!row||row.accepted_at||row.revoked_at||Date.parse(row.expires_at)<=Date.now())return 'unavailable';
 const {data:permission,error:permissionError}=await admin.rpc('company_can_invite',{p_org:row.organization_id,p_actor:actor,p_team:row.team_id});if(permissionError||!permission)return 'unavailable';
 if(row.email_status==='queued')return 'queued';
 const {RESEND_API_KEY:providerCredential}=process.env;
 const from=process.env.CODEZERO_INVITATION_FROM?.trim()||'Garciloga <acceso@garciloga.com>';
 if(process.env.CODEZERO_INVITATION_EMAIL!=='1'||!providerCredential)return 'prepared';
 let base:URL;try{base=new URL(process.env.NEXT_PUBLIC_APP_URL??'');if(base.protocol!=='https:'||base.username||base.password||base.search||base.hash||base.pathname!=='/'||/[\r\n]/.test(from))return 'prepared';}catch{return 'prepared';}
 const rate=await consumeRateLimit('company-invitation-mail:'+actor,3,3600);if(!rate.allowed)return 'prepared';
 const {data:claim,error:claimError}=await admin.rpc('claim_company_invitation_email',{p_invite:invitation,p_actor:actor});if(claimError||!claim)return 'prepared';
 const {data:claimed}=await admin.from('organization_invitations').select('email_attempts').eq('id',invitation).single();if(!claimed)return 'failed';
 const link=new URL('/teams/join?id='+invitation,base).toString();
 // Immutable payload + provider idempotency key permit safe retry after uncertain responses.
 const payload={from,to:[row.email],subject:'Garciloga | Invitación a tu equipo',text:`Te invitaron a una compañía en Garciloga.\n\nAbre ${link} e inicia sesión o regístrate con este correo. Debes verificarlo antes de aceptar.\nLa invitación vence el ${row.expires_at.slice(0,10)}. Si no esperabas esta invitación, puedes ignorarla. Tu contraseña es privada.`,
  html:`<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
  <body style="margin:0;background:#eef4ef;font-family:Arial,Helvetica,sans-serif;"><table width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="padding:30px 16px;"><table width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;"><tr><td bgcolor="#153d2e" style="background:#153d2e;color:#ffffff;font-size:25px;text-align:center;padding:25px;">Garciloga</td></tr><tr><td style="padding:30px;"><h1 style="color:#173d30;font-size:23px;">Te invitamos a tu equipo</h1><p style="color:#354c42;font-size:15px;line-height:25px;">Tu empresa te invita a formar parte de Garciloga.</p><p><a href="${link}" style="display:inline-block;background:#247650;color:#ffffff;text-decoration:none;padding:14px 20px;border-radius:8px;">Aceptar invitación</a></p><p style="color:#5a6c61;font-size:13px;line-height:21px;">La invitación vence el ${row.expires_at.slice(0,10)}. Utiliza tu correo verificado y nunca compartas contraseñas.</p></td></tr></table></td></tr></table></body></html>`};
 let queued=false,providerId:string|null=null;
 try{const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+providerCredential,'Content-Type':'application/json','Idempotency-Key':'garciloga-company-invite-'+invitation},body:JSON.stringify(payload),signal:AbortSignal.timeout(10000)});if(response.ok){const result=await response.json();if(typeof result.id==='string'){queued=true;providerId=result.id;}}}catch{}
 await admin.from('organization_invitations').update({email_status:queued?'queued':'failed',email_provider_id:providerId}).eq('id',invitation).eq('email_status','sending').eq('email_attempts',claimed.email_attempts);
 return queued?'queued':'failed';
}

