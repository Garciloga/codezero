/** Own domain + Stripe webhook operation. Nothing here buys a domain or edits DNS:
 * it validates configuration and lists the cut-over steps the owner must authorize. */
export type DomainEnv={[key:string]:string|undefined};
export function validHostname(host:string){
 return host.length<=253&&/^(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))+$/.test(host)&&!/^\d+(\.\d+){3}$/.test(host);
}
/** Canonical host redirect applies only to production GET/HEAD from a different host.
 * Webhooks (POST) and previews are never redirected. */
export function canonicalRedirect(env:DomainEnv,request:{method:string;host:string|null;pathname:string;search:string}){
 const canonical=env.GARCILOGA_CANONICAL_HOST?.toLowerCase();
 if(!canonical||!validHostname(canonical)||env.VERCEL_ENV!=='production')return null;
 if(!['GET','HEAD'].includes(request.method)||!request.host)return null;
 const host=request.host.toLowerCase().replace(/:\d+$/,'');
 if(host===canonical||!host.endsWith('.vercel.app'))return null;
 if(request.pathname.startsWith('/api/'))return null;
 return `https://${canonical}${request.pathname}${request.search}`;
}
export function domainStatus(env:DomainEnv){
 let app:URL|null=null;try{app=new URL(env.NEXT_PUBLIC_APP_URL??'');}catch{}
 const host=app?.hostname??null,canonical=env.GARCILOGA_CANONICAL_HOST?.toLowerCase()??null;
 const fromDomain=env.CODEZERO_INVITATION_FROM?.match(/@([a-z0-9.-]+)>?\s*$/i)?.[1]?.toLowerCase()??null;
 const checks=[
  {key:'app_url',ok:!!app&&app.protocol==='https:'&&app.pathname==='/',label:'La URL pública usa https y no tiene ruta.'},
  {key:'own_domain',ok:!!host&&!host.endsWith('.vercel.app')&&validHostname(host),label:'La URL pública usa un dominio propio, no *.vercel.app.'},
  {key:'canonical',ok:!!canonical&&canonical===host,label:'El host canónico coincide con la URL pública.'},
  {key:'stripe_webhook',ok:!!env.STRIPE_WEBHOOK_SECRET,label:'El secreto del webhook de Stripe está configurado.'},
  {key:'mail_domain',ok:!!fromDomain&&!!host&&(fromDomain===host||fromDomain.endsWith('.'+host)),label:'El remitente de correo usa el mismo dominio (o un subdominio).'},
 ];
 return {host,canonical,webhookUrl:host?`https://${host}/api/stripe/webhook`:null,checks,ready:checks.every(c=>c.ok)};
}
export const DOMAIN_CUTOVER_STEPS=[
 'Autorizar la compra del dominio y su renovación anual (decisión del propietario).',
 'Agregar el dominio al proyecto en Vercel y crear los registros DNS que Vercel indique.',
 'Esperar el certificado TLS y abrir el sitio por https en el dominio nuevo.',
 'Actualizar NEXT_PUBLIC_APP_URL y GARCILOGA_CANONICAL_HOST en producción y redesplegar.',
 'En Supabase Auth: Site URL y Redirect URLs con el dominio nuevo (conservar el anterior durante la transición).',
 'En Stripe: crear el endpoint https://<dominio>/api/stripe/webhook con los mismos eventos, copiar su secreto a STRIPE_WEBHOOK_SECRET y desactivar el anterior solo después de ver eventos procesados.',
 'En Resend: verificar el subdominio de envío (DKIM/SPF que entregue Resend, DMARC en monitoreo) y actualizar el remitente de invitaciones en las variables de producción.',
 'Probar registro, recuperación de contraseña, invitación a compañía y una compra en modo de prueba.',
] as const;
