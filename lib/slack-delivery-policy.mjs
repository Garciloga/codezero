const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function canDeliverSlackAssignment(connection,job){
 return Boolean(connection && job && connection.disconnected_at===null &&
   connection.notifications_enabled===true &&
   connection.access_token_ciphertext &&
   typeof connection.notification_channel_id==='string' &&
   /^C[A-Z0-9]{8,31}$/.test(connection.notification_channel_id) &&
   Array.isArray(connection.notification_categories) &&
   connection.notification_categories.includes('assignment') &&
   connection.organization_id===job.organization_id &&
   job.category==='assignment' && ID.test(job.id) && ID.test(job.organization_id));
}
export function slackAssignmentMessage(org,appUrl){
 if(!ID.test(org))throw Error('INVALID_ORGANIZATION');
 const base=new URL(appUrl);
 if(base.protocol!=='https:' && !(base.protocol==='http:'&&base.hostname==='localhost'))
   throw Error('INVALID_APP_ORIGIN');
 if(base.username||base.password||base.search||base.hash)throw Error('INVALID_APP_ORIGIN');
 const link=new URL('/teams/'+org+'/courses',base);
 return 'Garciloga · Hay una nueva asignación de aprendizaje para tu empresa. Consulta las actividades en tu espacio privado: '+link.toString();
}
export function slackRetrySeconds(message,attempt){
 const match=/^SLACK_RATE_LIMITED:(\d{1,5})$/.exec(message ?? '');
 if(match)return Math.min(3600,Math.max(10,Number(match[1])));
 return Math.min(1800,30*Math.pow(2,Math.min(5,Math.max(0,attempt-1))));
}
export function slackPermanentError(error){
 return /^SLACK_API_(?:invalid_auth|account_inactive|channel_not_found|not_in_channel|missing_scope|no_permission|is_archived)|^(?:SLACK_NOT_CONNECTED|SLACK_NOT_ALLOWED|SLACK_WORKSPACE_MISMATCH|SLACK_CHANNEL_NOT_AVAILABLE)$/.test(error??'');
}
