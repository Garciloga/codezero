/**
 * Nara QA Master · Phase 1: certification by module.
 * This is a catalog of CHECKS, not evidence. A listed scenario never means PASS.
 * All browser journeys are read-only; state-changing E2E require separate reviewed suites.
 */
export const QA_PROJECT_REF='lfbviwinvgcydgcpfezp';
export const QA_PERSONAS=Object.freeze(['learner','manager','owner','outsider']);
const entry=(id,title,unit,journeys,{requiresOrg=false,external=[]}={})=>({
 id,title,unit,journeys,requiresOrg,external,
 // Explicit certification debt: opening a route is not an end-to-end transaction.
 requiredAcceptance:['real-auth','stateful-journey','role-and-rls','reviewed-deployment']
});
const allow=(role,path,marker)=>({role,path,expect:'allow',marker});
const deny=(role,path)=>({role,path,expect:'deny'});
export const QA_MODULES=Object.freeze([
 entry('acceso','Acceso y sesiones',['tests/auth-invitation-errors.test.mjs','tests/rv4-release-quality.test.mjs'],[
  allow('learner','/profile','profile'),deny('outsider','/admin')]),
 entry('navegacion','Navegación y espacios',['tests/navigation-workspaces.test.mjs','tests/orbit-x-f3-tabs.test.mjs'],[
  allow('learner','/inicio?vista=alumno'),allow('owner','/admin#support-tickets','support-tickets'),deny('outsider','/admin')]),
 entry('soporte','Nara, soporte y tickets',['tests/nara-support-api-contract.test.mjs','tests/support-session.test.mjs'],[
  allow('learner','/help/tickets','ticket'),allow('owner','/admin#support-tickets','support-tickets'),deny('outsider','/admin')]),
 entry('organizaciones','Empresas, equipos y permisos',['tests/organization-command.test.mjs','tests/team-peer-progress-privacy.test.mjs'],[
  allow('manager','/teams/{orgA}'),deny('outsider','/teams/{orgA}')],{requiresOrg:true}),
 entry('academia','Academia y cursos',['tests/academy-migration-preflight.test.mjs','tests/growth-suite-ten-modules.test.mjs'],[
  allow('learner','/courses'),allow('manager','/teams/{orgA}/academy')],{requiresOrg:true}),
 entry('prisma','Prisma y decisiones',['tests/prisma-analytics.test.mjs','tests/prisma-team-decision-map.test.mjs'],[
  allow('learner','/detroid'),allow('learner','/detroid/capitulos')]),
 entry('growthplan','GrowthPlan',['tests/growth-suite-persisted-plan.test.mjs','tests/growth-suite-replans.test.mjs'],[
  allow('learner','/plan-90'),allow('manager','/teams/{orgA}/growth-plan')],{requiresOrg:true}),
 entry('conversation-lab','Conversation Lab',['tests/growth-suite-conversations.test.mjs'],[
  allow('learner','/detroid/conversaciones')]),
 entry('mentormatch','MentorMatch y mentorías',['tests/growth-suite-mentoring-sessions.test.mjs'],[
  allow('learner','/mentoring'),allow('manager','/teams/{orgA}/mentor-match')],{requiresOrg:true}),
 entry('onboarding','Onboarding 30/60/90',['tests/growth-suite-remaining-modules.test.mjs'],[
  allow('learner','/teams/{orgA}/my-onboarding'),allow('manager','/teams/{orgA}/onboarding')],{requiresOrg:true}),
 entry('one-on-one','Reuniones One-on-One',['tests/growth-suite-advanced.test.mjs'],[
  allow('learner','/one-on-one'),allow('manager','/teams/{orgA}/one-on-ones')],{requiresOrg:true}),
 entry('learning-roi','Learning ROI',['tests/growth-suite-project-campaign-trace.test.mjs'],[
  allow('owner','/teams/{orgA}/impact')],{requiresOrg:true}),
 entry('projectproof','ProjectProof',['tests/growth-suite-project-campaign-trace.test.mjs'],[
  allow('learner','/project-proof'),allow('manager','/teams/{orgA}/project-proof')],{requiresOrg:true}),
 entry('campaigns','Training Campaigns',['tests/growth-suite-remaining-modules.test.mjs'],[
  allow('manager','/teams/{orgA}/training-campaigns')],{requiresOrg:true,external:['email-delivery-sink']}),
 entry('movilidad','Career Mobility y pasaporte',['tests/growth-suite-remaining-modules.test.mjs','tests/garciloga-evolution-career.test.mjs'],[
  allow('learner','/pasaporte'),allow('learner','/growth/mobility')]),
 entry('finanzas','Finanzas y gastos',['tests/finance-invoice-expense.test.mjs','tests/finance-complete.test.mjs'],[
  allow('owner','/admin'),deny('outsider','/admin')],{external:['financial-transaction-qa']}),
 entry('pagos','Stripe y suscripciones',['tests/stripe-checkout-activation-guard.test.mjs','tests/seat-checkout-activation.test.mjs'],[
  allow('learner','/pricing')],{external:['stripe-test-webhook','subscription-renewal']}),
 entry('notificaciones','Notificaciones',['tests/notification-email-isolation.test.mjs'],[
  allow('learner','/notifications')],{external:['email-delivery-sink']}),
 entry('idiomas','Español, inglés, portugués y francés',['tests/localization-fr-release.test.mjs','tests/pt-br-release.test.mjs'],[
  allow('learner','/inicio?vista=alumno')],{external:['4-locale-content-browser']}),
 entry('android','Android web y APK',['tests/mobile-experience.test.mjs','tests/orbit-x-f3-tabs.test.mjs'],[
  allow('learner','/inicio?vista=alumno')],{external:['android-physical-device']})
]);
export const findModule=id=>QA_MODULES.find(m=>m.id===id)??null;
export function resolveJourneyPath(journey,orgA){
 if(!journey.path.includes('{orgA}'))return journey.path;
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orgA??''))throw Error('QA_ORG_A_NOT_VERIFIED');
 return journey.path.replaceAll('{orgA}',orgA);
}
export function summarizeChecks(checks,requirements){
 const failed=checks.filter(c=>c.status==='FAIL');
 const blocked=checks.filter(c=>c.status==='BLOCKED');
 const pass=checks.filter(c=>c.status==='PASS');
 // Evidence debt cannot be inferred from source tests, a READY build or route smoke.
 const missing=requirements.filter(x=>!checks.some(c=>c.id===x&&c.status==='PASS'));
 return {status:failed.length?'FAIL':blocked.length||missing.length?'BLOCKED':'PASS',
  pass:pass.length,fail:failed.length,blocked:blocked.length,missingEvidence:missing};
}
