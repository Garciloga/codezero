import {notFound} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {Button} from '../../../ui';
import styles from './capabilities.module.css';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {SUITE_CATALOG} from '../../../../lib/suite-navigation.ts';
import {customerFeatures,type FeatureSpec} from '../../../../lib/feature-catalog.ts';
import {companyFeatureState,COMPANY_FEATURE_LABELS,type CompanyAccessSnapshot} from '../../../../lib/feature-access-view.ts';
import {companyOperationalCapabilityContext} from '../../../../lib/capability-decision-server.ts';
import {evaluateCapability,verifiedCapabilityHref,CAPABILITY_CHECK_LABELS} from '../../../../lib/capability-decision.ts';
import {companyLegacyPreflightContext} from '../../../../lib/legacy-capability-preflight-server.ts';
import {evaluateLegacyPrerequisites,legacyCapabilityHref} from '../../../../lib/legacy-capability-preflight.ts';
import {LEGACY_CAPABILITY_RULES} from '../../../../lib/legacy-capability-preflight.ts';
import {VERIFIED_CAPABILITY_RULES} from '../../../../lib/capability-decision.ts';
import {TALENT_CAPABILITY_RULES,evaluateTalentPrerequisites,talentCapabilityHref} from '../../../../lib/talent-capability-preflight.ts';
import {companyTalentPreflightContext} from '../../../../lib/talent-capability-preflight-server.ts';
import '../company-console.css';

export const dynamic='force-dynamic';
export const metadata={title:'Catálogo de capacidades · Garciloga',robots:{index:false,follow:false}};
const scopes={personal:'Personal',team:'Equipo',organization:'Empresa',service:'Servicio'} as const;

/**
 * Read-only inventory for authenticated company members.
 * No new subscription decisions, checkout, prices or privilege grants.
 */
export default async function CompanyCapabilities({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 const ctx=await companyContext(org);
 if(!ctx)notFound();
 const internal=await isPlatformInternalOrganization(org);

 // Query as the signed-in actor, never with service_role. RLS remains authoritative.
 // Older installations without the commercial tables simply report verification
 // unavailable; that is not evidence that the client has not paid.
 const [entitlements,seats]=internal?[null,null]:await Promise.all([
  ctx.supabase.from('organization_module_entitlements')
   .select('entitlement_key,active,seat_limit,valid_until')
   .eq('organization_id',org).limit(500),
  ctx.supabase.from('organization_module_seats')
   .select('entitlement_key,user_id').eq('organization_id',org).eq('user_id',ctx.user.id).limit(500)
 ]);
 const [operational,legacy,talent]=await Promise.all([
  companyOperationalCapabilityContext(ctx,org),
  companyLegacyPreflightContext(ctx,org),
  companyTalentPreflightContext(ctx,org)
 ]);
 const snapshot:CompanyAccessSnapshot={
  verified:!internal&&!entitlements?.error&&!seats?.error&&Boolean(entitlements&&seats)
   &&(entitlements?.data?.length??500)<500&&(seats?.data?.length??500)<500,
  actorId:ctx.user.id,
  entitlements:entitlements?.data??[],
  seats:seats?.data??[],
 };
 const suites=SUITE_CATALOG.filter(s=>s.customerFacing);
 const total=customerFeatures().length;
 const mapped=customerFeatures().filter(f=>f.stage==='route_mapped').length;
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
  <p className={styles.back}><Button variant="ghost" href={'/teams/'+org+'/modules'}>← Volver a módulos y licencias</Button></p>
  <header className={styles.hero}>
   <div className="gx-heading"><p className="gx-eyebrow">Garciloga 360° · Catálogo funcional</p><h1>Capacidades de {ctx.company.name}</h1></div>
   <p>Explora las funciones ordenadas por suite y módulo. Aquí se describe su propiedad funcional; tu contrato, permisos y disponibilidad operativa se verifican por separado.</p>
  </header>
  <section className={styles.section} aria-labelledby="cap-summary">
   <h2 id="cap-summary">Inventario organizado</h2>
   <div className={styles.metrics} role="group" aria-label="Resumen del inventario"><div><strong>{suites.length}</strong><span>Suites</span></div><div><strong>{total}</strong><span>Capacidades registradas</span></div><div><strong>{mapped}</strong><span>Con ruta identificada</span></div></div>
   <p><strong>{Object.keys(VERIFIED_CAPABILITY_RULES).length}</strong> verificaciones de licencia empresarial y <strong>{Object.keys(LEGACY_CAPABILITY_RULES).length}</strong> preverificaciones de rutas existentes y <strong>{Object.keys(TALENT_CAPABILITY_RULES).length}</strong> rutas Talent con reglas independientes. Las demás capacidades conservan sus permisos anteriores mientras se concilian.</p>
   <p>Una ruta identificada no significa que el módulo esté operativo, incluido o disponible para comprar. Los permisos verificados solo permiten ir a la herramienta, que vuelve a validar cada operación.</p>
   {internal?<p className={styles.notice} role="status">Organización interna Garciloga: las excepciones comerciales no sustituyen los permisos de cada herramienta.</p>:
    !snapshot.verified?<p className={styles.notice} role="status">No se pudo verificar el catálogo nuevo de derechos. Se conservan todos los contratos y accesos existentes; consulta tus licencias y facturación para confirmar las condiciones.</p>:
    <p className={styles.notice} role="status">Derechos comprobados con tu sesión y las políticas de acceso de tu empresa. Los productos heredados se mantienen en sus sistemas de licencias actuales.</p>}
   {ctx.manager&&<p><Button variant="secondary" href={'/teams/'+org+'/mi-plan'}>Mi plan y mis módulos</Button></p>}
  </section>
  {suites.map(suite=>{
   const items=customerFeatures(suite.id as FeatureSpec['suite']);
   return <section className={styles.section} key={suite.id} aria-labelledby={'cap-'+suite.id}>
    <h2 id={'cap-'+suite.id}>{suite.title}</h2>
    <p className={styles.suiteCount}>{items.length} capacidades · agrupadas por función, no por pantalla.</p>
    <div className={styles.featureGrid}>
     {items.map(feature=>{
      const state=companyFeatureState(feature,snapshot);
      const decision=evaluateTalentPrerequisites(feature,talent)??evaluateLegacyPrerequisites(feature,legacy)??evaluateCapability(feature,operational);
      const href=decision.state==='permission_verified'?verifiedCapabilityHref(feature.id,org):
       TALENT_CAPABILITY_RULES[feature.id as keyof typeof TALENT_CAPABILITY_RULES]?
        ['legacy_prerequisites_verified','talent_service_entry'].includes(decision.state)?talentCapabilityHref(feature.id,org):null:
       ['legacy_prerequisites_verified','purchase_path_available'].includes(decision.state)?legacyCapabilityHref(feature.id,org):null;
      const status=feature.stage==='planned'?COMPANY_FEATURE_LABELS.planned:
       internal?'Empresa interna · sujeto a permiso operativo':COMPANY_FEATURE_LABELS[state];
      return <article className={styles.feature} key={feature.id}>
       <p className={styles.eyebrow}>{feature.module.replaceAll('_',' ')} · {scopes[feature.scope]}</p>
       <h3>{feature.title}</h3>
       <p>{feature.description}</p>
       <p className={styles.status}><strong>{status}</strong></p>
       <p className={styles.verification}>Verificación operativa: {CAPABILITY_CHECK_LABELS[decision.state]}</p>
       {href&&<p className={styles.featureAction}><Button variant="secondary" href={href}>{decision.state==='purchase_path_available'?'Consultar acceso o contratación':decision.state==='talent_service_entry'?'Consultar servicio Talent':'Abrir herramienta'}</Button></p>}
       {feature.entitlementKey&&<p className={styles.meta}>Derecho comercial: <span translate="no">{feature.entitlementKey}</span></p>}
       <small className={styles.meta}>Referencia funcional: <span translate="no">{feature.id}</span></small>
      </article>;
     })}
    </div>
   </section>;
  })}
  <section className={styles.section}>
   <h2>¿Qué corresponde a mi plan?</h2>
   <p>Las funciones todavía sin vínculo comercial verificado están señaladas como pendientes de conciliación, no como bloqueadas ni gratuitas. Los cobros de Talent y los complementos anteriores conservan sus recorridos independientes.</p>
   <div className={styles.actions}><Button variant="secondary" href={'/teams/'+org+'/modules'}>Ver licencias existentes</Button><Button variant="secondary" href="/my-modules">Ver mis módulos personales</Button></div>
  </section>
 </main></LocalizedContent>;
}
