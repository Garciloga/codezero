/**
 * Nara QA — critical end-to-end journeys consolidated from the independent
 * full-platform master (#398). This is a minimum-acceptance register, NOT proof.
 * It must never convert a route smoke, unit PASS or partial browser check into
 * a production release certificate.
 */
export const CRITICAL_JOURNEYS=Object.freeze([
 {id:'registration-individual',title:'Registro individual',modules:['acceso'],required:['register','verify-email','sign-in','persist-profile','teardown']},
 {id:'registration-enterprise',title:'Registro empresarial',modules:['acceso','organizaciones'],required:['register-organization','assign-owner','tenant-boundary','teardown']},
 {id:'password-recovery',title:'Recuperación de contraseña',modules:['acceso'],required:['request-reset','redeem-token','reject-reuse','sign-in','teardown']},
 {id:'checkout-stripe-test-webhook-entitlement',title:'Checkout Stripe Test y derechos del plan',modules:['pagos'],required:['checkout-test','signed-webhook','persist-entitlement','prevent-duplicate','teardown']},
 {id:'subscription-renew-cancel-prorate-discount-seats',title:'Renovación, cancelación, descuentos y seats',modules:['pagos'],required:['renewal-test','cancel-test','proration','discount','seats','teardown']},
 {id:'invoice-storage-expense-dashboard-privacy-cleanup',title:'Factura adjunta y gasto reflejado',modules:['finanzas'],required:['upload-invoice','persist-file','persist-expense','dashboard-readback','privacy','teardown']},
 {id:'course-progress-decisions-certification-persistence',title:'Curso, decisiones y certificaciones',modules:['academia','prisma'],required:['enroll','progress','decision-consequence','certificate','persist-readback','teardown']},
 {id:'team-invite-roles-assignment-rls',title:'Invitaciones, roles y RLS entre empresas',modules:['organizaciones'],required:['invite','role-assignment','role-negative','cross-tenant-denial','teardown']},
 {id:'support-create-reply-close-history-privacy-cleanup',title:'Tickets de soporte de principio a fin',modules:['soporte'],required:['create-ticket','reply','close','history','cross-tenant-denial','teardown']},
 {id:'languages-es-en-pt-fr-persistence',title:'Idiomas ES, EN, PT y FR',modules:['idiomas'],required:['es-ui','en-ui','pt-ui','fr-ui','persist-preference','teardown']},
 {id:'integrations-notifications-webhooks-permissions',title:'Notificaciones y webhooks',modules:['notificaciones','campaigns'],required:['permission','delivery-sink','signed-provider-event','negative-path','teardown']},
 {id:'nara-disabled-features-inaccessible',title:'Nara 0.2 desactivada',modules:['soporte'],required:['hidden-ui','route-denied','ticket-support-unchanged']},
 {id:'android-apk-emulator-login-logout',title:'APK Android con autenticación',modules:['android'],required:['apk-provenance','install','login','navigate','logout','teardown']},
 {id:'android-physical-push',title:'Push en dispositivo físico',modules:['android','notificaciones'],required:['device-provenance','push-opt-in','delivery','tap-through','logout','teardown']}
]);
const SHA=/^[a-f0-9]{40}$/i;
const DEPLOYMENT=/^dpl_[a-zA-Z0-9]+$/;

/**
 * Read-only mapping of independently attested browser evidence to critical
 * obligations. Existing module-level checks are PARTIAL signals only. The
 * unimplemented complete critical journeys stay NOT_COVERED, never PASS.
 */
export function buildCriticalReport({modules=[],browser=null,expectedTargetSha=null,expectedDeploymentId=null}={}){
 const known=new Set(modules.map(m=>m.id));
 const trusted=Boolean(
  browser?.kind==='real-browser-auth'&&
  SHA.test(expectedTargetSha??'')&&
  DEPLOYMENT.test(expectedDeploymentId??'')&&
  browser.targetSha===expectedTargetSha&&
  browser.targetDeploymentId===expectedDeploymentId&&
  browser.runnerSha&&SHA.test(browser.runnerSha)&&
  browser.runnerSha!==browser.targetSha&&
  browser.teardown==='PASS'&&
  Array.isArray(browser.checks)&&
  browser.checks.some(c=>c.id==='target-stability'&&c.status==='PASS')
 );
 const rows=CRITICAL_JOURNEYS.map(j=>{
  const missingModules=j.modules.filter(m=>!known.has(m));
  const observed=trusted?browser.checks.filter(c=>
   j.modules.some(m=>c.id==='stateful:'+m)&&
   ['PASS','FAIL','BLOCKED'].includes(c.status)
  ).map(c=>({id:c.id,status:c.status})):[];
  return {
   ...j,status:missingModules.length?'BLOCKED':'NOT_COVERED',
   reason:missingModules.length?'MODULE_NOT_IN_QA_CATALOG':'FULL_CRITICAL_JOURNEY_EVIDENCE_REQUIRED',
   missingModules,partialBrowserSignals:observed,certified:false
  };
 });
 return {schemaVersion:1,kind:'critical-journey-gap-inventory-not-certification',
  criticalJourneys:rows.length,catalogued:rows.filter(r=>!r.missingModules.length).length,
  notCovered:rows.filter(r=>r.status==='NOT_COVERED').length,
  blocked:rows.filter(r=>r.status==='BLOCKED').length,
  browserEvidenceAttested:trusted,productionAuthorized:false,certified:false,rows};
}
