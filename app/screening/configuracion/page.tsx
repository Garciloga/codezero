import { localeContext } from "../../../lib/localization/server";
import { st } from "../../../lib/screening/i18n";
import { SCREENING_CHECK_TYPES, SENSITIVE_CHECK_TYPES } from "../../../lib/screening/feature";
import { CHECK_LABEL } from "../../../lib/screening/labels";
import { ASSIGNABLE_ROLES, BILLING_MODES, BILLING_MODE_LABEL, COUNTRIES, PERMISSIONS, PERMISSION_LABEL, ROLE_LABEL, effectivePermissions, money, type OperatorRole, type Person } from "../../../lib/screening/model";
import { ADAPTERS } from "../../../lib/screening/adapters";
import { dateLocale, requireScreening } from "../../../lib/screening/server";
import { ActionButton, ActionForm } from "../ui";
import * as A from "../ops-actions";
import { ScreeningNav } from "../nav";
import s from "../../desempeno/desempeno.module.css";

const INTEGRATION_STATUS: Record<string, string> = {
  pending_configuration: "Pendiente de configuración", configured_disabled: "Configurada, deshabilitada", active: "Activa", error: "Con error", suspended: "Suspendida",
};

export default async function ConfigPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { locale } = await localeContext();
  const t = (v: string) => st(locale, v);
  const sp = await searchParams;
  const ctx = await requireScreening(sp.empresa, "config");
  const { supabase } = ctx;
  const org = ctx.current.organizationId, dl = dateLocale(locale);
  const [settings, dirRes, policies, services, packages, clients, clientUsers, integrations, events, incidents] = await Promise.all([
    supabase.from("screening_org_settings").select("*").eq("organization_id", org).maybeSingle(),
    supabase.rpc("screening_people", { p_org: org }),
    supabase.from("screening_jurisdiction_policies").select("*").eq("organization_id", org).order("country"),
    supabase.from("screening_services").select("*").eq("organization_id", org).order("code"),
    supabase.from("screening_packages").select("id,name,service_codes,client_id,active").eq("organization_id", org).order("name"),
    supabase.from("screening_clients").select("id,name,tax_id,country,contact_email,active,credit_balance,monthly_case_limit").eq("organization_id", org).order("name"),
    supabase.from("screening_client_users").select("client_id,user_id,active,can_request,can_download,can_view_billing").eq("organization_id", org),
    supabase.from("screening_integrations").select("*").eq("organization_id", org),
    supabase.from("screening_integration_events").select("id,integration_id,kind,ok,detail,created_at").eq("organization_id", org).order("created_at", { ascending: false }).limit(30),
    supabase.from("screening_security_incidents").select("id,severity,description,status,created_at").eq("organization_id", org).order("created_at", { ascending: false }).limit(20),
  ]);
  const cfg = settings.data;
  const dir = (dirRes.data as Person[] | null) ?? [];
  const countryOpts = COUNTRIES.map(c => ({ id: c.code, label: c.name }));
  const checkOpts = SCREENING_CHECK_TYPES.map(c => ({ id: c, label: CHECK_LABEL[c] }));
  const clientOpts = (clients.data ?? []).map(c => ({ id: c.id, label: c.name }));
  const hid = { organizationId: org };
  const fmt = (d: string) => new Date(d).toLocaleString(dl, { dateStyle: "medium", timeStyle: "short" });

  return (
    <main className={s.page}>
      <header className={s.hero}>
        <p className={s.eyebrow}>{t("Background Screening")}</p>
        <header className="gx-heading"><h1>{t("Configuración del módulo")}</h1></header>
        <p className={s.lead}>{t("País, idioma, marca, roles, políticas por jurisdicción, catálogo de servicios, clientes e integraciones.")}</p>
        <ScreeningNav locale={locale} roles={ctx.roles} current={ctx.current} active="/screening/configuracion" />
      </header>

      <section className={s.panel}>
        <h2>{t("Contrato y preferencias")}</h2>
        <p className={s.muted}>
          {t("Contrato")}: {cfg?.contract_active === false ? t("Desactivado") : t("Activo")}{cfg?.contract_valid_until ? " · " + t("vigente hasta") + " " + new Date(cfg.contract_valid_until).toLocaleDateString(dl) : ""}
          {" · "}{t("Cobros reales")}: {cfg?.real_charges_enabled ? t("Habilitados") : t("Deshabilitados (modo prueba)")}
          {cfg?.is_demo ? " · DEMO" : ""}
        </p>
        <ActionForm action={A.saveSettingsAction} submit="Guardar configuración" hidden={{ ...hid, white_label_field: "1", require_qa_field: "1", auto_assign_field: "1" }} reset={false} fields={[
          { name: "default_country", label: "País predeterminado", type: "select", required: true, options: countryOpts, defaultValue: cfg?.default_country ?? "MX" },
          { name: "currency", label: "Moneda (ISO 4217)", max: 3, defaultValue: cfg?.currency ?? "MXN" },
          { name: "locale", label: "Idioma", type: "select", required: true, defaultValue: cfg?.locale ?? "es", options: [{ id: "es", label: "Español" }, { id: "en", label: "English" }, { id: "pt", label: "Português" }, { id: "fr", label: "Français" }] },
          { name: "timezone", label: "Zona horaria (IANA)", max: 64, defaultValue: cfg?.timezone ?? "America/Mexico_City" },
          { name: "sla_default_days", label: "SLA predeterminado (días)", type: "number", min: 1, max: 90, defaultValue: String(cfg?.sla_default_days ?? 5) },
          { name: "retention_days", label: "Retención de expedientes cerrados (días)", type: "number", min: 30, max: 3650, defaultValue: String(cfg?.retention_days ?? 365) },
          { name: "monthly_case_limit", label: "Límite mensual de investigaciones (vacío = sin límite)", type: "number", min: 1, defaultValue: cfg?.monthly_case_limit ? String(cfg.monthly_case_limit) : "" },
          { name: "tax_rate_bp", label: "Impuesto en puntos base (1600 = 16%)", type: "number", min: 0, max: 5000, defaultValue: String(cfg?.tax_rate_bp ?? 0) },
          { name: "billing_mode", label: "Modelo comercial", type: "select", required: true, defaultValue: cfg?.billing_mode ?? "per_case", options: BILLING_MODES.map(b => ({ id: b, label: BILLING_MODE_LABEL[b] })) },
          { name: "require_qa", label: "Exigir revisión de calidad antes de finalizar", type: "checkbox", defaultValue: cfg?.require_qa === false ? "" : "1" },
          { name: "auto_assign", label: "Asignar automáticamente al crear", type: "checkbox", defaultValue: cfg?.auto_assign ? "1" : "" },
          { name: "brand_name", label: "Nombre comercial (white-label)", max: 120, defaultValue: cfg?.brand_name ?? "" },
          { name: "brand_logo_url", label: "URL HTTPS del logo", type: "url", max: 400, defaultValue: cfg?.brand_logo_url ?? "" },
          { name: "brand_primary_color", label: "Color principal", type: "color", defaultValue: cfg?.brand_primary_color ?? "#1F3A5F" },
          { name: "white_label", label: "Ocultar la marca Garciloga en portales e informes", type: "checkbox", defaultValue: cfg?.white_label ? "1" : "" },
          { name: "report_footer", label: "Pie de página de informes", type: "textarea", max: 400, defaultValue: cfg?.report_footer ?? "" },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Operadores y permisos")}</h2>
        <p className={s.muted}>{t("Cada operador necesita un asiento del módulo (licencia por operador). Clientes externos y personas candidatas no consumen asientos.")}</p>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Persona")}</th><th>{t("Rol en el módulo")}</th><th>{t("Carga")}</th><th>{t("Permisos efectivos")}</th><th /></tr></thead>
          <tbody>{dir.map(p => {
            const role = (p.operatorActive ? p.operatorRole : ["owner", "admin"].includes(p.memberRole) ? p.memberRole : null) as OperatorRole | null;
            return (
              <tr key={p.userId}>
                <td>{p.name}</td>
                <td>{role ? t(ROLE_LABEL[role]) : <span className={s.muted}>{t("Sin acceso")}</span>}</td>
                <td>{p.openCases}{p.maxOpen ? "/" + p.maxOpen : ""}</td>
                <td className={s.muted}>{role ? effectivePermissions(role, p.extra ?? [], p.revoked ?? []).map(x => t(PERMISSION_LABEL[x])).join(", ") : "—"}</td>
                <td>{p.memberRole !== "owner" && (
                  <ActionForm action={A.saveOperatorAction} submit="Guardar" hidden={{ ...hid, userId: p.userId }} closable="Editar" reset={false} fields={[
                    { name: "role", label: "Rol", type: "select", required: true, defaultValue: p.operatorRole ?? "investigator", options: ASSIGNABLE_ROLES.map(r => ({ id: r, label: ROLE_LABEL[r] })) },
                    { name: "maxOpen", label: "Máximo de casos abiertos", type: "number", min: 1, max: 500, defaultValue: String(p.maxOpen ?? 25) },
                    { name: "extra", label: "Permisos adicionales", type: "select", multiple: true, options: PERMISSIONS.map(x => ({ id: x, label: PERMISSION_LABEL[x] })) },
                    { name: "revoked", label: "Permisos retirados", type: "select", multiple: true, options: PERMISSIONS.map(x => ({ id: x, label: PERMISSION_LABEL[x] })) },
                    { name: "inactive", label: "Desactivar acceso al módulo", type: "checkbox", defaultValue: p.operatorRole && !p.operatorActive ? "1" : "" },
                  ]} />
                )}</td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </section>

      <section className={s.panel}>
        <h2>{t("Políticas por jurisdicción")}</h2>
        <p className={s.callout}>{t("Las consultas de antecedentes penales, judiciales, policiales o administrativas están deshabilitadas por defecto. Solo se habilitan por país con fundamento legal y revisión jurídica registrada, y nunca como requisito estándar para todas las personas candidatas.")}</p>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("País")}</th><th>{t("Verificación")}</th><th>{t("Permitida")}</th><th>{t("Revisión jurídica")}</th><th>{t("Retención")}</th><th>{t("Transferencia internacional")}</th></tr></thead>
          <tbody>{(policies.data ?? []).map(p => (
            <tr key={p.id}><td>{p.country}</td><td>{t(CHECK_LABEL[p.check_type] ?? p.check_type)}</td><td>{p.allowed ? t("Sí") : t("No")}</td>
              <td>{p.legal_reviewed_at ? `${p.legal_reviewed_by} · ${new Date(p.legal_reviewed_at).toLocaleDateString(dl)}` : t("Pendiente")}</td>
              <td>{p.retention_days ? p.retention_days + " " + t("días") : "—"}</td><td>{p.cross_border_transfer_allowed ? t("Permitida") : t("No permitida")}</td></tr>
          ))}</tbody>
        </table></div>
        <ActionForm action={A.savePolicyAction} submit="Guardar política" hidden={hid} closable="Agregar o editar política" fields={[
          { name: "country", label: "País", type: "select", required: true, options: countryOpts },
          { name: "checkType", label: "Verificación", type: "select", required: true, options: checkOpts.map(o => ({ ...o, label: o.label + ((SENSITIVE_CHECK_TYPES as readonly string[]).includes(o.id) ? " ⚖" : "") })) },
          { name: "allowed", label: "Permitida en este país", type: "checkbox" },
          { name: "legalBasis", label: "Fundamento legal y finalidad (obligatorio para antecedentes)", type: "textarea", max: 600 },
          { name: "reviewedBy", label: "Revisión jurídica realizada por (nombre / despacho)", max: 160 },
          { name: "retention", label: "Retención específica (días)", type: "number", min: 30, max: 3650 },
          { name: "consentClause", label: "Cláusula específica de consentimiento", type: "textarea", max: 1200 },
          { name: "transfer", label: "Permitir transferencia internacional de estos datos", type: "checkbox" },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Catálogo de servicios")}</h2>
        <p className={s.muted}>{t("Los precios los define el propietario. Un servicio sin precio registra consumos como «pendiente de precio» y nunca genera cobros.")}</p>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Código")}</th><th>{t("Servicio")}</th><th>{t("Verificación")}</th><th>{t("País")}</th><th>{t("Precio")}</th><th>{t("Costo proveedor")}</th><th>{t("Créditos")}</th><th>{t("SLA")}</th><th>{t("Estado")}</th></tr></thead>
          <tbody>{(services.data ?? []).map(v => (
            <tr key={v.id}><td className={s.num}>{v.code}</td><td>{v.name}</td><td>{t(CHECK_LABEL[v.check_type] ?? v.check_type)}</td><td>{v.country ?? t("Todos")}</td>
              <td>{v.price_cents === null ? t("Sin precio aprobado") : money(v.price_cents, v.currency, dl)}</td><td>{money(v.provider_cost_cents, v.currency, dl)}</td>
              <td>{v.credit_cost}</td><td>{v.sla_days} {t("días")}</td><td>{v.active ? t("Activo") : t("Inactivo")}</td></tr>
          ))}</tbody>
        </table></div>
        <ActionForm action={A.saveServiceAction} submit="Guardar servicio" hidden={hid} closable="Agregar o editar servicio" fields={[
          { name: "code", label: "Código (único)", required: true, max: 40 },
          { name: "name", label: "Nombre comercial", required: true, max: 120 },
          { name: "checkType", label: "Verificación", type: "select", required: true, options: checkOpts },
          { name: "country", label: "País (vacío = todos)", type: "select", options: countryOpts },
          { name: "price", label: "Precio unitario (vacío hasta aprobación)", type: "number", min: 0, step: "0.01" },
          { name: "currency", label: "Moneda", max: 3, defaultValue: cfg?.currency ?? "MXN" },
          { name: "providerCost", label: "Costo del proveedor externo", type: "number", min: 0, step: "0.01" },
          { name: "creditCost", label: "Créditos por uso", type: "number", min: 0, max: 1000, defaultValue: "1" },
          { name: "sla", label: "SLA (días)", type: "number", min: 1, max: 90, defaultValue: "5" },
          { name: "inactive", label: "Inactivo", type: "checkbox" },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Paquetes de verificaciones")}</h2>
        <ul className={s.list}>{(packages.data ?? []).map(p => (
          <li key={p.id}><span><strong>{p.name}</strong> · {p.service_codes.join(", ")}{p.client_id ? " · " + (clients.data?.find(c => c.id === p.client_id)?.name ?? "") : ""}</span><span className={s.muted}>{p.active ? t("Activo") : t("Inactivo")}</span></li>
        ))}</ul>
        <ActionForm action={A.savePackageAction} submit="Guardar paquete" hidden={hid} closable="Nuevo paquete" fields={[
          { name: "name", label: "Nombre", required: true, max: 120 },
          { name: "codes", label: "Servicios incluidos", type: "select", multiple: true, required: true, options: (services.data ?? []).map(v => ({ id: v.code, label: `${v.code} · ${v.name}` })) },
          { name: "clientId", label: "Exclusivo para cliente (opcional)", type: "select", options: clientOpts },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Empresas cliente y portal externo")}</h2>
        <ul className={s.list}>{(clients.data ?? []).map(c => {
          const users = (clientUsers.data ?? []).filter(u => u.client_id === c.id);
          return (
            <li key={c.id}>
              <div>
                <p className={s.name}>{c.name} <span className={s.tag}>{c.country}</span>{!c.active && <span className={s.tag}> {t("Inactivo")}</span>}</p>
                <p className={s.muted}>{c.tax_id ?? ""} {c.contact_email ?? ""} · {t("Créditos")}: {c.credit_balance}{c.monthly_case_limit ? ` · ${t("Límite mensual")}: ${c.monthly_case_limit}` : ""} · {users.length} {t("usuarios del portal")}</p>
                {users.map(u => (
                  <ActionForm key={u.user_id} inline action={A.setClientUserAction} submit="Guardar" hidden={{ clientId: c.id, userId: u.user_id }} reset={false} fields={[
                    { name: "active", label: "Activo", type: "checkbox", defaultValue: u.active ? "1" : "" },
                    { name: "request", label: "Puede solicitar", type: "checkbox", defaultValue: u.can_request ? "1" : "" },
                    { name: "download", label: "Puede descargar informes", type: "checkbox", defaultValue: u.can_download ? "1" : "" },
                    { name: "billing", label: "Ve consumos y créditos", type: "checkbox", defaultValue: u.can_view_billing ? "1" : "" },
                  ]} />
                ))}
              </div>
              <div className={s.rowActions}>
                <ActionForm action={A.inviteClientUserAction} submit="Crear invitación" hidden={{ clientId: c.id }} closable="Invitar usuario" fields={[{ name: "email", label: "Correo", type: "email", required: true, max: 254 }]} />
                <ActionForm action={A.saveClientAction} submit="Guardar" hidden={{ ...hid, clientId: c.id }} closable="Editar" reset={false} fields={[
                  { name: "name", label: "Nombre", required: true, max: 160, defaultValue: c.name },
                  { name: "taxId", label: "Identificación fiscal", max: 40, defaultValue: c.tax_id ?? "" },
                  { name: "country", label: "País", type: "select", required: true, options: countryOpts, defaultValue: c.country },
                  { name: "email", label: "Correo de contacto", type: "email", defaultValue: c.contact_email ?? "" },
                  { name: "limit", label: "Límite mensual de investigaciones", type: "number", min: 1, defaultValue: c.monthly_case_limit ? String(c.monthly_case_limit) : "" },
                  { name: "inactive", label: "Inactivo (revoca el acceso del portal)", type: "checkbox", defaultValue: c.active ? "" : "1" },
                ]} />
              </div>
            </li>
          );
        })}</ul>
        <ActionForm action={A.saveClientAction} submit="Agregar cliente" hidden={hid} closable="Nuevo cliente" fields={[
          { name: "name", label: "Nombre", required: true, max: 160 },
          { name: "taxId", label: "Identificación fiscal", max: 40 },
          { name: "country", label: "País", type: "select", required: true, options: countryOpts, defaultValue: cfg?.default_country ?? "MX" },
          { name: "email", label: "Correo de contacto", type: "email" },
          { name: "limit", label: "Límite mensual de investigaciones", type: "number", min: 1 },
        ]} />
      </section>

      <section className={s.panel}>
        <h2>{t("Centro de integraciones")}</h2>
        <p className={s.callout}>{t("Ningún conector consulta instituciones hasta contar con contrato, credenciales y autorización legal. Las credenciales viven solo en el servidor: aquí se registra el nombre de la variable, nunca el secreto.")}</p>
        <div className={s.tableWrap}><table className={s.table}>
          <thead><tr><th>{t("Conector")}</th><th>{t("País")}</th><th>{t("Tipo")}</th><th>{t("Estado")}</th><th>{t("Requisito")}</th><th>{t("Alternativa manual")}</th><th /></tr></thead>
          <tbody>{ADAPTERS.map(a => {
            const row = (integrations.data ?? []).find(i => i.adapter_key === a.key);
            return (
              <tr key={a.key}>
                <td><strong>{a.name}</strong>{row?.provider ? <><br /><span className={s.muted}>{row.provider}</span></> : null}</td>
                <td>{a.country ?? t("Internacional")}</td><td>{a.verificationType}</td>
                <td><span className={row?.status === "active" ? s.badgeGood : s.badgeWarn}>{t(INTEGRATION_STATUS[row?.status ?? "pending_configuration"])}</span>
                  {row?.last_test_at && <><br /><span className={s.muted}>{t("Última prueba")}: {row.last_test_ok ? "OK" : t("fallida")} · {fmt(row.last_test_at)}</span></>}</td>
                <td className={s.muted}>{t(a.requirement)}</td>
                <td className={s.muted}>{t(a.manualFallback)}</td>
                <td className={s.rowActions}>
                  <ActionForm action={A.saveIntegrationAction} submit="Guardar" hidden={{ ...hid, adapterKey: a.key }} closable="Configurar" reset={false} fields={[
                    { name: "provider", label: "Proveedor contratado", max: 120, defaultValue: row?.provider ?? "" },
                    { name: "credentialRef", label: "Nombre de la variable de servidor con la credencial", max: 80, defaultValue: row?.credential_ref ?? "" },
                    { name: "legalRef", label: "Referencia del contrato / autorización legal", max: 300, defaultValue: row?.legal_authorization_ref ?? "" },
                    { name: "rateLimit", label: "Límite de solicitudes por minuto", type: "number", min: 1, max: 6000, defaultValue: String(row?.rate_limit_per_minute ?? 10) },
                    { name: "cost", label: "Costo por consulta", type: "number", min: 0, step: "0.01" },
                    { name: "retries", label: "Reintentos controlados", type: "number", min: 0, max: 5, defaultValue: String(row?.max_retries ?? 2) },
                    { name: "alertEmail", label: "Correo de alertas", type: "email", defaultValue: row?.alert_email ?? "" },
                    { name: "suspend", label: "Suspender", type: "checkbox", defaultValue: row?.status === "suspended" ? "1" : "" },
                  ]} />
                  {row && <ActionButton action={A.testIntegrationAction} hidden={{ integrationId: row.id }} label="Probar conexión" />}
                  {row && a.implemented && <ActionButton action={A.activateIntegrationAction} hidden={{ integrationId: row.id, active: row.status === "active" ? "0" : "1" }} label={row.status === "active" ? "Desactivar" : "Activar"} />}
                </td>
              </tr>
            );
          })}</tbody>
        </table></div>
        {!!events.data?.length && (
          <details><summary>{t("Historial de operaciones de integraciones")}</summary>
            <ul className={s.list}>{events.data!.map(e => <li key={e.id}><span>{e.kind} · {e.ok ? "OK" : "ERROR"} · {e.detail}</span><span className={s.muted}>{fmt(e.created_at)}</span></li>)}</ul>
          </details>
        )}
      </section>

      <section className={s.panel}>
        <h2>{t("Incidentes de seguridad")}</h2>
        <ul className={s.list}>{(incidents.data ?? []).map(i => (
          <li key={i.id}><span><span className={i.severity === "critical" || i.severity === "high" ? s.tagCritical : s.tag}>{i.severity}</span> {i.description}</span>
            <span className={s.rowActions}><span className={s.muted}>{i.status} · {fmt(i.created_at)}</span>
              {i.status !== "resolved" && <ActionButton action={A.updateIncidentAction} hidden={{ incidentId: i.id, status: i.status === "open" ? "contained" : "resolved" }} label={i.status === "open" ? "Marcar contenido" : "Marcar resuelto"} />}</span></li>
        ))}</ul>
        <ActionForm action={A.reportIncidentAction} submit="Registrar incidente" hidden={hid} closable="Registrar incidente" fields={[
          { name: "severity", label: "Severidad", type: "select", required: true, options: [{ id: "low", label: "Baja" }, { id: "medium", label: "Media" }, { id: "high", label: "Alta" }, { id: "critical", label: "Crítica" }] },
          { name: "description", label: "Descripción (sin datos personales innecesarios)", type: "textarea", required: true, max: 2000 },
        ]} />
      </section>

      {cfg?.is_demo && (
        <section className={s.panel}>
          <h2>{t("Entorno demostrativo")}</h2>
          <p className={s.muted}>{t("Carga expedientes con datos completamente ficticios en esta organización demo.")}</p>
          <ActionButton action={A.seedDemoAction} hidden={hid} label="Cargar datos demostrativos" />
        </section>
      )}
    </main>
  );
}
