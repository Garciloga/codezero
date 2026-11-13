import LocalizedContent from "../components/localization/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createServerSupabase, getServerUser } from "../../lib/supabase-server";
import ProfilePhotoSettings from "../components/profile-photo-settings";
import PresenceReport from "../components/presence-report";
import SignOutButton from "../components/signout-button";
import GarcilogaSocialLinks from "../components/garciloga-social-links";
import { workspaceEnabled } from "../../lib/workspace-sandbox";
import { accountNavigation } from "../../lib/organization-server";
import {platformInternalOrganizationForOwner} from "../../lib/platform-internal-server";
import {readCompanyMobileExperiences} from "../../lib/company-mobile-experience";
import CompanyMobileModeSetting from "../components/enterprise/company-mobile-mode-setting";
import "../design-system/tokens.css";
import "../design-system/app-components.css";

type PageProps = { searchParams: Promise<{ updated?: string; avisos?: string; correo?: string; presencia?: string; mobile?: string; mobile_org?: string }> };

export default async function ProfilePage({ searchParams }: PageProps) {
  const { updated, avisos, correo, presencia, mobile, mobile_org } = await searchParams;
  const presenceDays=[7,30,90].includes(Number(presencia))?Number(presencia):30;
  const supabase = await createServerSupabase();
  const { data: { user } } = await getServerUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("email,full_name,role,plan_name,status,billing_status,stripe_customer_id,stripe_cancel_at_period_end,created_at,avatar_version")
    .eq("id", user.id)
    .single();

  const internalOrganization=profile?.role==="owner"?await platformInternalOrganizationForOwner(user.id):null;

  const { data: certificate } = await supabase
    .from("certificates")
    .select("id,title,issued_at")
    .eq("user_id", user.id)
    .eq("certificate_type", "codezero-complete")
    .maybeSingle();

  const cloudAppearance = workspaceEnabled();
  const account = await accountNavigation();
  const hasOrganization = Boolean(account?.organization);
  const companyAdminChoices=(account?.organizations??[]).filter(org=>["owner","admin"].includes(org.role));
  const mobileModes=await readCompanyMobileExperiences(supabase,companyAdminChoices.map(org=>org.organization_id));
  const mobileProfiles=companyAdminChoices.map(org=>({
    id:org.organization_id,name:org.name??'Empresa',mode:mobileModes.get(org.organization_id)??'classic'
  }));
  return (
    <LocalizedContent><main className="wrap profile-page gds-app">
      <header className="gx-heading gds-app-heading-row">
        <div>
          <p className="gx-eyebrow">PERFIL</p>
          <h1>Mi cuenta</h1>
          <p>Consulta tu cuenta y estado de aprendizaje.</p>
        </div>
        <Link prefetch={false} className="btn secondary" href="/dashboard">Volver a Mi Garciloga</Link>
      </header>

      {!!account?.organizations?.length && <section className="card" aria-label="Mis contratos laborales">
        <h2>Mis contratos laborales</h2>
        <p>Consulta las condiciones y documentos que tu organización haya puesto en tu expediente.</p>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          {account.organizations.map(org=><Link key={org.organization_id} prefetch={false} className="btn secondary"
             href={`/teams/${org.organization_id}/person/${user.id}/contracts`}>
            Contratos · <span translate="no">{org.name}</span>
          </Link>)}
        </div>
      </section>}
      {updated === "1" && (
        <p className="gds-callout" role="status">
          <b>Perfil actualizado.</b>
        </p>
      )}
      {updated === "invalid" && (
        <p className="gds-callout" role="status">
          <b>Escribe un nombre de entre 2 y 100 caracteres.</b>
        </p>
      )}
      {updated === "error" && (
        <p className="gds-callout" role="status">
          <b>No pudimos actualizar tu perfil en este momento.</b>
        </p>
      )}

      <div className="grid grid2">
        <section className="card">
          <h2>Datos</h2>
          <ProfilePhotoSettings userId={user.id} name={profile?.full_name || "Mi cuenta"} initialVersion={profile?.avatar_version}/>
          <p><b>Nombre:</b> {profile?.full_name ? <span translate="no">{profile.full_name}</span> : "Sin configurar"}</p>
          <p><b>Email:</b> <span translate="no">{profile?.email || user.email}</span></p>
          <p><b>Rol:</b> {profile?.role}</p>

          <form action="/api/profile/update" method="post" style={{display:"grid",gap:10,marginTop:20}}>
            <label htmlFor="full_name"><b>Nombre para tu perfil y certificado</b></label>
            <input
              id="full_name"
              name="full_name"
              defaultValue={profile?.full_name ?? ""}
              minLength={2}
              maxLength={100}
              required
              placeholder="Tu nombre"
              style={{padding:10,borderRadius:10,border:"1px solid #d8dee8"}}
            />
            <button className="btn secondary" type="submit">Guardar nombre</button>
          </form>
        </section>

        <section className="card">
          <h2>Suscripción</h2>
          {internalOrganization?
            <><p><strong>Organización interna Enterprise · Sin cargo ni límite comercial de empleados.</strong></p>
             <p><Link prefetch={false} className="btn" href={'/teams/'+internalOrganization.id}>Administrar mi organización Garciloga</Link></p>
             <p><Link prefetch={false} className="btn secondary" href={'/teams/'+internalOrganization.id+'/settings'}>Configurar equipos y permisos</Link></p>
             <p>Tu cuenta propietaria tiene cuotas internas de ejercicios, exámenes, proyectos y consultas de IA sin límite comercial.</p></>:
            <p><Link prefetch={false} className="btn" href="/organizations/free">Crear o administrar mi organización gratis · 5 empleados</Link></p>}
          {profile?.role !== 'owner' && <p><Link prefetch={false} className="btn secondary" href="/teams/seats">Contratar o administrar seats · mínimo 5 usuarios</Link></p>}
          <p><b>Plan:</b> <span translate="no" style={{textTransform:"capitalize"}}>{profile?.plan_name}</span></p>
          <p><b>Estado de cuenta:</b> {profile?.status}</p>
          {profile?.plan_name !== "free" && (
            <p><b>{internalOrganization?'Organización interna':'Estado de facturación'}:</b> {internalOrganization?'Sin cargo · Acceso Enterprise':profile?.billing_status ?? "pendiente"}</p>
          )}
          {profile?.stripe_cancel_at_period_end && (
            <p className="muted">Cancelación programada al finalizar el periodo vigente.</p>
          )}

          {!internalOrganization&&profile?.plan_name && profile.plan_name !== "free" && profile.stripe_customer_id ? (
            <form action="/api/stripe/portal" method="post" style={{ marginTop: 20 }}>
              <button className="btn secondary" type="submit">
                Administrar suscripción
              </button>
            </form>
          ) : !internalOrganization&&profile?.plan_name && profile.plan_name !== "free" ? (
            <p className="muted" style={{ marginTop: 20 }}>
              Este acceso fue asignado sin una suscripción de Stripe. Para cambios de plan, contacta soporte.
            </p>
           ) : !internalOrganization ? (
            <div style={{ marginTop: 20 }}>
              <Link prefetch={false} className="btn secondary" href="/pricing">
                Ver planes
              </Link>
            </div>
          ) : null}

          {certificate && (
            <div style={{ marginTop: 20 }}>
              <span className="pill">CERTIFICACIÓN</span>
              <p>{certificate.title}</p>
              <Link prefetch={false} className="btn secondary" href="/certificate">Ver certificado</Link>
            </div>
          )}
        </section>
      </div>

      {workspaceEnabled()&&<><nav aria-label="Periodo de tiempo de uso" style={{display:'flex',gap:10,marginTop:18}}>{[7,30,90].map(d=><Link key={d} prefetch={false} href={'/profile?presencia='+d} className="btn secondary" aria-current={d===presenceDays?'page':undefined}>{d} días</Link>)}</nav><PresenceReport actorId={user.id} days={presenceDays}/></>}
      {mobileProfiles.length>0&&<div id="preferencias-moviles" style={{marginTop:18}}>
        <h2>Experiencia móvil para mis empresas</h2>
        <p>Como propietario o administrador puedes elegir qué experiencia móvil ven los empleados de cada organización. Las otras empresas y las cuentas personales conservan sus preferencias.</p>
        {mobileProfiles.map(org=><CompanyMobileModeSetting key={org.id} organizationId={org.id} companyName={org.name} current={org.mode} returnTo="profile" status={mobile_org===org.id?mobile:undefined}/>)}
      </div>}
      <section className="card" id="preferencias" style={{marginTop:18}}>
        <h2>Preferencias y configuraciones</h2>
        <p>Tu apariencia, colores, notificaciones, correos y las configuraciones empresariales ahora están reunidas en <strong>Ajustes</strong>.</p>
        <Link className="btn" href="/ajustes">Abrir Ajustes</Link>
      </section>
      {hasOrganization && <p><Link prefetch={false} className="btn secondary" href="/teams">Mis equipos y organigrama</Link></p>}
      <div className="card" style={{marginTop:18}}>
        <h2>Privacidad y soporte</h2>
        <p className="muted">
          Puedes descargar una copia de tus datos de cuenta y aprendizaje. Para correcciones,
          eliminación u otras solicitudes relacionadas con tus datos, utiliza
          el formulario de privacidad o escribe a
          {" "}<a href="mailto:codescerooficial@gmail.com">codescerooficial@gmail.com</a>.
        </p>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <Link prefetch={false} className="btn" href="/privacy-requests">Solicitar acceso o eliminación de datos</Link>
          <Link prefetch={false} className="btn secondary" href="/help">Centro de ayuda</Link>
          <Link prefetch={false} className="btn secondary" href="/help/tickets">Mis tickets</Link>
          <Link prefetch={false} className="btn secondary" href="/portfolio">Mi portafolio público</Link>
          <a className="btn secondary" href="/api/profile/export">Descargar mis datos</a>
        </div>
        <SignOutButton placement="profile"/>
      </div>
      <section className="card" style={{marginTop:18}} aria-labelledby="profile-social-heading">
        <h2 id="profile-social-heading">Garciloga en redes sociales</h2>
        <p className="muted">Síguenos para conocer novedades y contenido profesional.</p>
        <GarcilogaSocialLinks />
      </section>
    </main></LocalizedContent>
  );
}



