import Link from 'next/link';
import {readPlanLayoutContext} from '../../lib/plan-layout-server';
import {orderHomeLinks} from '../../lib/plan-layout-composer';
import {notFound,redirect} from 'next/navigation';
import {getServerUser,createServerSupabase} from '../../lib/supabase-server';
import {accountNavigation} from '../../lib/organization-server';
import {companyContext} from '../../lib/company-server';
import {freeOrganizationsForCurrentUser} from '../../lib/free-organization-server';
import {requireOwner} from '../../lib/admin';
import {workspaceEnabled,workspaceProductionEnabled,workspaceSandboxEnabled} from '../../lib/workspace-sandbox';
import {ecosystemEnabled} from '../../lib/eco/ecosystem';
import {notificationEmailEnabled} from '../../lib/notification-email-policy.mjs';
import {mobilePushEnabled} from '../../lib/mobile-push';
import {mobileWidgetEnabled} from '../../lib/mobile-widget';
import {settingsCatalog} from '../../lib/settings-catalog';
import LocalizedContent from '../components/localization/server';
import AppearanceSettings from '../components/appearance-settings';
import NotificationPreferences from '../components/notification-preferences';
import NotificationEmailPreferences from '../components/notification-email-preferences';
import MobilePushSettings from '../mobile/mobile-push-settings';
import MobileWidgetSettings from '../mobile/mobile-widget-settings';
import './ajustes.css';
import '../mobile/mobile.css';

export const dynamic='force-dynamic';
export const metadata={title:'Ajustes · Garciloga',robots:{index:false,follow:false}};
type Search={empresa?:string;avisos?:string;correo?:string};

export default async function SettingsHome({searchParams}:{searchParams:Promise<Search>}){
 const {data:{user}}=await getServerUser();
 if(!user)redirect('/login');
 const q=await searchParams;
 const nav=await accountNavigation();
 const organizations=nav?.organizations??[];
 // A requested company MUST belong to the active signed-in account; no
 // query parameter can be used to make another tenant appear configurable.
 const selected=q.empresa
  ?organizations.find(o=>o.organization_id===q.empresa)
  :nav?.organization??null;
 if(q.empresa&&!selected)notFound();
 const org=selected?.organization_id??null;
 const ctx=org?await companyContext(org):null;
 if(org&&!ctx)notFound();
 const orgRole=ctx?.membership.role??null;
 const canManageOrg=['owner','admin'].includes(orgRole??'');
 const canSchedule=['owner','admin','manager','supervisor'].includes(orgRole??'');
 const cloud=workspaceEnabled();
 const supabase=await createServerSupabase();
 const [appearanceResult,freeResult,ownerResult,timeResult]=await Promise.all([
  cloud?supabase.from('user_preferences').select('mode,accent,colors')
   .eq('user_id',user.id).maybeSingle():Promise.resolve({data:null,error:null}),
  cloud?freeOrganizationsForCurrentUser():Promise.resolve(null),
  nav?.profile?.role==='owner'?requireOwner(user.id).then(()=>true).catch(()=>false):Promise.resolve(false),
  ctx&&canSchedule?Promise.all([
   ctx.supabase.rpc('has_module_access',{p_org:org!,p_entitlement:'time_tracking'}),
   ctx.supabase.rpc('tt_my_context',{p_org:org!})
  ]):Promise.resolve(null)
 ]);
 const timeAccess=Boolean(timeResult&&timeResult[0].data===true&&!timeResult[0].error
  &&!timeResult[1].error
  &&['owner','admin','manager','supervisor'].includes(
    (timeResult[1].data as {role?:string}|null)?.role??''));
 const freeOrg=(freeResult?.organizations??[]).find(f=>
  f.owner_id===user.id&&freeResult?.memberships.some(m=>
   m.organization_id===f.id&&m.role==='owner'))??null;
 const notices=cloud,emails=cloud&&notificationEmailEnabled();
 const push=mobilePushEnabled(),widget=mobileWidgetEnabled();
 const catalogGroups=settingsCatalog({
  orgId:ctx?.company.id??null,orgRole,timeTracking:timeAccess,
  academy360:canManageOrg&&ecosystemEnabled(),freeOrgId:freeOrg?.id??null,
  platformOwner:ownerResult,discounts:workspaceProductionEnabled()||workspaceSandboxEnabled(),
  notices,emails,mobilePush:push,mobileWidget:widget
 });
 // GARCILOGA_ADAPTIVE_NAV only: drop settings of modules outside the verified plan/seat (RLS read).
 // Role filtering stays in settingsCatalog, so the composer is asked as owner and can only narrow.
 const planContext=ctx&&process.env.GARCILOGA_ADAPTIVE_NAV==='1'?await readPlanLayoutContext(ctx.supabase,org!,user.id):null;
 // Unverified/expired contracts never hide settings: the safe state applies to the operational menu only.
 const groups=planContext?.contract==='verified'?catalogGroups.map(g=>{
  const kept=new Set(orderHomeLinks(g.links.map(l=>({href:l.href,label:l.title})),{session:'resolved',organizationId:org!,...planContext,
   role:'owner',flags:{},locale:'es-MX',theme:'system',proposedPlansActive:false}).map(l=>l.href));
  return {...g,links:g.links.filter(l=>kept.has(l.href))};
 }).filter(g=>g.links.length>0):catalogGroups;
 const quickPolicyLinks=groups.flatMap(group=>group.links).filter(item=>
   item.key==='politicas-ausencias'||item.key==='horarios');
 const organizationName=ctx?.company.name??null;
 return <LocalizedContent><main className="wrap settings-hub">
  <header className="settings-hub-hero">
   <div className="settings-hub-hero-mark" aria-hidden="true">⚙</div>
   <div><span className="pill">CENTRO DE CONFIGURACIÓN</span>
    <h1>Ajustes de Garciloga</h1>
    <p>Organiza las preferencias de tu cuenta y configura las reglas de cada área desde un mismo lugar.
     Aquí no se realizan las operaciones de los módulos: aquí se define <strong>cómo deben funcionar</strong>.</p>
   </div>
  </header>
  {organizations.length>1&&<nav className="settings-org-picker" aria-label="Empresa que deseas configurar">
   <strong>Empresa seleccionada</strong>
   {organizations.map(c=><Link key={c.organization_id}
    href={'/ajustes?empresa='+encodeURIComponent(c.organization_id)}
    className={'settings-org-choice'+(org===c.organization_id?' is-selected':'')}
    aria-current={org===c.organization_id?'page':undefined}>
    <span translate="no">{c.name}</span></Link>)}
  </nav>}
  {organizationName&&<section className="settings-context" aria-label="Contexto de empresa">
   <div><strong translate="no">{organizationName}</strong><p>
    Configuración empresarial visible según tu rol: <strong>{orgRole==='owner'?'Propietario':
    orgRole==='admin'?'Administrador':orgRole==='manager'?'Líder de equipo':
    orgRole==='supervisor'?'Supervisor':'Colaborador'}</strong>.
   </p></div>
   {canManageOrg&&<Link className="btn secondary" href={'/teams/'+encodeURIComponent(org!)}>
    Ir al panel operativo</Link>}
  </section>}
  {quickPolicyLinks.length>0&&<section className="settings-policy-shortcuts" aria-labelledby="settings-policy-heading">
    <div className="settings-policy-shortcuts-head">
      <span className="pill">CONFIGURA EN 3 PASOS</span>
      <h2 id="settings-policy-heading">Tus políticas, sin complicaciones</h2>
      <p>Selecciona un área, ajusta las reglas que necesites y guarda. Los permisos y registros históricos permanecen protegidos.</p>
    </div>
    <div className="settings-policy-cards">
      {quickPolicyLinks.map(item=><Link className="settings-policy-card" href={item.href} key={item.key} prefetch={false}>
        <span className="settings-policy-icon" aria-hidden="true">{item.key==='politicas-ausencias'?'🌿':'◷'}</span>
        <span className="settings-policy-copy">
          <strong>{item.key==='politicas-ausencias'?'Vacaciones y ausencias':'Mi jornada y Time Tracking'}</strong>
          <span>{item.key==='politicas-ausencias'
            ?'Selecciona tipos de ausencia y agrégalos a las políticas. Personaliza días y aprobaciones.'
            :'Define horarios, retardos, descansos y horas extra con ajustes agrupados.'}</span>
          <em>Configurar políticas</em>
        </span>
        <span className="settings-entry-arrow" aria-hidden="true">›</span>
      </Link>)}
    </div>
  </section>}
  <nav className="settings-hub-shortcuts" aria-label="Categorías de ajustes">
   {groups.map(g=><a key={g.id} href={'#'+g.id}>{g.title}</a>)}
  </nav>
  {groups.map(g=><section key={g.id} id={g.id} className="settings-category" aria-labelledby={'settings-'+g.id}>
   <div className="settings-category-head">
    <div><h2 id={'settings-'+g.id}>{g.title}</h2><p>{g.subtitle}</p></div>
    <span className="settings-count">{g.links.length} {g.links.length===1?'configuración':'configuraciones'}</span>
   </div>
   <div className="settings-items">
    {g.links.map(item=><Link key={item.key} className="settings-entry" href={item.href} prefetch={false}>
     <span className="settings-entry-symbol" aria-hidden="true">⚙</span>
     <span className="settings-entry-body"><strong>{item.title}</strong>
      <span>{item.description}</span></span>
     <span className="settings-entry-arrow" aria-hidden="true">›</span>
    </Link>)}
   </div>
  </section>)}
  <section className="settings-editors" aria-labelledby="settings-personal-editors">
   <h2 id="settings-personal-editors">Mis preferencias</h2>
   <p>Se guardan desde aquí. Los controles de equipos y políticas siguen utilizando sus formularios originales con permisos y auditoría.</p>
   <div id="apariencia" className="settings-anchor"><AppearanceSettings
    userId={user.id} initialPreference={appearanceResult.data} syncEnabled={cloud}/></div>
   {notices&&<div id="avisos" className="settings-anchor">
    {q.avisos==='guardado'&&<p role="status" className="notice">Preferencias de avisos guardadas.</p>}
    {q.avisos==='error'&&<p role="alert" className="notice">No se pudieron guardar tus preferencias de avisos.</p>}
    <NotificationPreferences userId={user.id}/></div>}
   {emails&&<div id="correos" className="settings-anchor"><NotificationEmailPreferences
    userId={user.id} status={q.correo}/></div>}
   {(push||widget)&&<div id="dispositivo" className="settings-anchor">
    <h3>Dispositivo móvil</h3>
    <p>Controles exclusivos de tu teléfono. Las opciones que requieren la app nativa solo se activan desde Android o iOS.</p>
    {push&&<MobilePushSettings/>}
    {widget&&<MobileWidgetSettings/>}
   </div>}
  </section>
  <footer className="settings-hub-footer">
   <p>Si un área no aparece, no existe una configuración independiente habilitada para tu rol o esta versión. Los permisos de acceso se comprueban de nuevo al abrir cada pantalla.</p>
   <Link href="/inicio" className="btn secondary">Volver a mi inicio</Link>
  </footer>
 </main></LocalizedContent>;
}
