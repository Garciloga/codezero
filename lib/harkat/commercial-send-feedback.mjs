const messages={
 commercial_no_contacts:'No hay correos de contacto válidos. Añade o importa contactos reales antes de enviar.',
 commercial_no_consent:'No se envió ningún correo: falta registrar el permiso comercial de los contactos.',
 commercial_language_missing:'No se envió ningún correo: falta confirmar el país y el idioma de los contactos con permiso.',
 commercial_no_spanish:'No hay contactos con permiso e idioma español confirmado para esta plantilla.',
 commercial_blocked:'No hay destinatarios habilitados: revisa permisos, bajas y bloqueos.',
 commercial_none:'No hay destinatarios nuevos habilitados. Revisa pausas, idioma y envíos ya reservados.',
 commercial_disabled:'El envío está bloqueado por configuración incompleta. Revisa el Centro de comunicaciones.',
 commercial_expired:'La solicitud caducó. Vuelve a comprobar la página antes de enviar.',
 commercial_repeated:'Esta solicitud ya se procesó. Revisa el historial antes de iniciar otro envío.',
 commercial_selection_unavailable:'No pudimos comprobar los destinatarios. No se inició ningún envío.',
 commercial_unavailable:'No pudimos preparar la presentación. Revisa el historial y los datos del contacto.',
 commercial_rate_limited:'Alcanzaste el límite de intentos. Espera antes de volver a comprobar.',
 commercial_accepted:'El proveedor aceptó el correo. Esto todavía no confirma su entrega ni una respuesta.',
 commercial_queued:'Solicitud registrada, todavía sin confirmación de envío. Revisa el estado del trabajo.',
 commercial_existing:'Ya existe un envío de esta plantilla para el contacto. No se creó otra copia.',
 commercial_uncertain:'El proveedor no confirmó el resultado. Revisa el historial; no reenvíes el mensaje.',
 commercial_preview:'Vista previa preparada. No se ha enviado ningún correo.',
 commercial_response_unconfirmed:'No pudimos confirmar el resultado de la solicitud. Revisa el historial antes de intentarlo otra vez.',
 commercial_session_required:'Tu sesión no permite esta acción. Vuelve a iniciar sesión con la cuenta de propietario.'
};
export function commercialFeedback(code){
 const known=Object.hasOwn(messages,code??'');
 return {code:known?code:'commercial_unavailable',message:known?messages[code]:messages.commercial_unavailable,
  tone:code==='commercial_accepted'?'success':code==='commercial_queued'||code==='commercial_existing'||code==='commercial_preview'?'info':'warning'};
}
export function commercialNoRecipientCode(d){
 if(d.contacts===0)return 'commercial_no_contacts';
 if(d.contacts>0&&d.missingConsent>=d.contacts)return 'commercial_no_consent';
 if(d.allowedBeforeLanguage===0)return 'commercial_blocked';
 if(d.allowedBeforeLanguage>0&&d.eligible===0)return d.unidentifiedCountry>0?'commercial_language_missing':'commercial_no_spanish';
 return 'commercial_none';
}
/** Server configuration only; never serializes environment values. */
export function commercialConfigurationGaps(env){
 let https=false;try{https=new URL(env.NEXT_PUBLIC_APP_URL??'').protocol==='https:';}catch{}
 return [
  ['queue',env.HARKAT_BULK_QUEUE_ENABLED==='1'],['delivery',env.HARKAT_BULK_SEND_ENABLED==='1'],
  ['transport',env.HARKAT_EMAIL_SEND_MODE==='resend'],['approval',env.HARKAT_EMAIL_SENDING_APPROVED==='1'],
  ['provider_key',Boolean(env.VERCEL_ENV==='production'?env.HARKAT_RESEND_API_KEY:(env.HARKAT_RESEND_API_KEY||env.RESEND_API_KEY))],
  ['unsubscribe',Boolean(env.HARKAT_UNSUBSCRIBE_SECRET)],['https_origin',https]
 ].filter(([,ready])=>!ready).map(([name])=>name);
}
export function commercialSendingConfigured(env){return commercialConfigurationGaps(env).length===0;}
export function commercialErrorReason(error){
 const message=error instanceof Error?error.message:'';
 return /^(HARKAT_AUDIENCE_[A-Z_]+|TEMPLATE_SELECTION_UNAVAILABLE|TEMPLATE_SELECTION_LIMIT)$/.test(message)?message:'UNCLASSIFIED';
}
