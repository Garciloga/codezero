import {harkatSelfTestQaEnvironment} from './communications-test-qa.ts';
/** Read-only, secret-free configuration checklist for the Harkat owner.
 * A configured environment variable is NOT proof of inbox delivery.
 */
export type HarkatMailReadiness={
 label:string;
 configured:boolean;
 detail:string;
};
export function harkatMailReadiness(env:Record<string,string|undefined>=process.env):HarkatMailReadiness[]{
 const url=env.NEXT_PUBLIC_APP_URL;
 const appOrigin=(()=>{
  try{const p=new URL(url??'');return p.protocol==='https:';}catch{return false;}
 })();
 return [
  {label:'Entorno QA aislado para la prueba',configured:harkatSelfTestQaEnvironment(env),
   detail:'La vista previa debe usar el proyecto Supabase QA; la credencial privada también debe pertenecer a QA.'},
  {label:'Credencial de envío Resend',configured:Boolean(env.HARKAT_RESEND_API_KEY||env.RESEND_API_KEY),
   detail:'Clave del lado servidor. Verificar permisos de envío y dominio desde Resend.'},
  {label:'Origen HTTPS para enlaces de baja',configured:appOrigin,
   detail:'NEXT_PUBLIC_APP_URL debe utilizar HTTPS y el dominio público correcto.'},
  {label:'Firma de enlaces de baja',configured:Boolean(env.HARKAT_UNSUBSCRIBE_SECRET&&env.HARKAT_UNSUBSCRIBE_SECRET.length>=32),
   detail:'Secreto HMAC persistente y exclusivo del servidor, sin valores expuestos.'},
  {label:'Firma del webhook existente',configured:Boolean(env.RESEND_WEBHOOK_SECRET),
   detail:'El canal de eventos ya existe; el secreto debe corresponder a ese webhook.'},
  {label:'Recepción de comprobantes Harkat',configured:env.HARKAT_WEBHOOK_RECEIPTS_ENABLED==='1',
   detail:'Activar solo cuando la migración de recibos esté presente en el entorno.'},
  {label:'Prueba individual a propietario',configured:env.HARKAT_EMAIL_TEST_ENABLED==='1'
    &&env.HARKAT_EMAIL_SEND_MODE==='resend'&&env.HARKAT_EMAIL_SENDING_APPROVED==='1',
   detail:'Solo permite una prueba explícita hacia el buzón corporativo propio.'},
  {label:'Programación de la cola',configured:env.HARKAT_BULK_QUEUE_ENABLED==='1',
   detail:'Permite crear trabajos, pero no puede despacharlos por sí sola.'},
  {label:'Despacho masivo',configured:env.HARKAT_BULK_SEND_ENABLED==='1'
    &&env.HARKAT_EMAIL_SEND_MODE==='resend'&&env.HARKAT_EMAIL_SENDING_APPROVED==='1',
   detail:'Debe permanecer apagado hasta comprobar el módulo y verificar los consentimientos.'},
  {label:'Ejecución horaria',configured:env.HARKAT_SCHEDULED_DISPATCH_ENABLED==='1'
    &&Boolean(env.CRON_SECRET),
   detail:'Cron horario independiente, autenticado y desactivado por defecto.'}
 ];
}
