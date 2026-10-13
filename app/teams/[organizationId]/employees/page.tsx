import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../../lib/admin";
import { companyCapacity, companyContext } from "../../../../lib/company-server";
import {
  EMPLOYEE_PAGE_SIZE, EMPLOYEE_ROLES, employeeFilters, employeeSearchParams,
  escapeEmployeeLike, type EmployeeRow,
} from "../../../../lib/company-employee-roster";
import LocalizedContent from "../../../components/localization/server";

export const dynamic = "force-dynamic";
type Query = { q?: string; role?: string; status?: string; page?: string; result?: string };

export default async function CompanyEmployees({
  params, searchParams,
}: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<Query>;
}) {
  const { organizationId: org } = await params;
  const session = await companyContext(org);
  // Global platform administrators do not inherit membership in every company.
  if (!session?.manager) notFound();
  const rawParams = await searchParams;
  const filters = employeeFilters(rawParams);
  const admin = createAdminSupabase();
  let query = admin.from("organization_memberships")
    .select("user_id,display_name,role,reports_to,job_title,active", { count: "exact" })
    .eq("organization_id", org);
  if (filters.q) query = query.ilike("display_name", "%" + escapeEmployeeLike(filters.q) + "%");
  if (filters.role !== "all") query = query.eq("role", filters.role);
  if (filters.status !== "all") query = query.eq("active", filters.status === "active");
  const [{ data, count, error }, activeResult, invitationResult, capacity] = await Promise.all([
    query.order("display_name").order("user_id")
      .range((filters.page - 1) * EMPLOYEE_PAGE_SIZE, filters.page * EMPLOYEE_PAGE_SIZE - 1),
    admin.from("organization_memberships")
      .select("user_id", { count: "exact", head: true })
      .eq("organization_id", org).eq("active", true),
    admin.from("organization_invitations")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", org)
      .is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()),
    companyCapacity(org),
  ]);
  if (error || activeResult.error || invitationResult.error) throw Error("COMPANY_ROSTER_UNAVAILABLE");
  const members = (data ?? []) as EmployeeRow[];
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / EMPLOYEE_PAGE_SIZE));
  const qs = employeeSearchParams(filters).toString();
  const exportHref = "/api/teams/" + org + "/employees/export" + (qs ? "?" + qs : "");
  const href = (page: number) => {
    const params = employeeSearchParams(filters, page).toString();
    return "/teams/" + org + "/employees" + (params ? "?" + params : "");
  };
  const ownedByCurrentUser = session.membership.role === "owner";
  return <LocalizedContent><main className="wrap">
    <h1>Administración de empleados</h1>
    <p translate="no">{session.company.name}</p>
    <p><Link prefetch={false} href={"/teams/" + org + "/settings"}>Configuración de la compañía</Link> · <Link prefetch={false} href={"/teams/" + org + "/permissions"}>Roles y jerarquías</Link></p>
    <section className="card">
      <h2>Plantilla y capacidad</h2>
      <p>Activos: {activeResult.count ?? 0} · Invitaciones pendientes: {invitationResult.count ?? 0} · Asientos utilizados y reservados: {capacity.used} / {capacity.contract?.seat_limit ?? 0} · Disponibles: {capacity.available}</p>
      <p>Suspender una membresía revoca el acceso a esta compañía, pero no elimina la cuenta personal ni los accesos a otras empresas.</p>
      <p><Link className="btn" href={"/teams/" + org + "/invite"}>Invitar empleado</Link></p>
    </section>
    {rawParams.result && <p role="status">{rawParams.result === "saved" ? "Cambios guardados." : "No se pudieron guardar los cambios. Comprueba el rol, jerarquía, cupo o la protección del último responsable."}</p>}
    <section className="card">
      <h2>Buscar empleados</h2>
      <form method="get" action={"/teams/" + org + "/employees"}>
        <label>Nombre<input name="q" defaultValue={filters.q} maxLength={80}/></label>
        <label>Rol<select name="role" defaultValue={filters.role}><option value="all">Todos</option>{EMPLOYEE_ROLES.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
        <label>Estado<select name="status" defaultValue={filters.status}><option value="all">Todos</option><option value="active">Activos</option><option value="inactive">Inactivos</option></select></label>
        <button className="btn secondary">Buscar</button>
      </form>
      <p>{count ?? 0} coincidencias · Página {filters.page} de {pageCount}</p>
      <p><a href={exportHref}>Exportar esta selección a CSV</a> (máximo 5,000 registros).</p>
    </section>
    {members.length === 0 && <section className="card"><p>No hay empleados con estos filtros.</p></section>}
    {members.map(member => {
      const ownerRestricted = member.role === "owner" && !ownedByCurrentUser;
      return <section className="card" key={member.user_id}>
        <h2 translate="no">{member.display_name}</h2>
        <p>{member.active ? "Acceso activo" : "Acceso suspendido"} · {EMPLOYEE_ROLES.find(r => r.id === member.role)?.label ?? "Rol desconocido"}</p>
        {ownerRestricted ? <p>Solo el responsable de esta compañía puede modificar este registro.</p> :
          <form action="/api/teams/manage" method="post">
            <input type="hidden" name="action" value="member"/>
            <input type="hidden" name="return_to" value="employees"/>
            <input type="hidden" name="organization_id" value={org}/>
            <input type="hidden" name="user_id" value={member.user_id}/>
            <input type="hidden" name="reports_to" value={member.reports_to ?? ""}/>
            <label>Rol<select name="role" defaultValue={member.role}>
              {EMPLOYEE_ROLES.filter(r => r.id !== "owner" || ownedByCurrentUser).map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select></label>
            <label>Puesto de trabajo<input name="job_title" maxLength={120} defaultValue={member.job_title ?? ""}/></label>
            <label><input name="active" type="checkbox" value="1" defaultChecked={member.active}/> Acceso habilitado</label>
            <button className="btn secondary">Guardar rol, puesto y estado</button>
          </form>}
      </section>;
    })}
    <nav aria-label="Páginas de empleados">
      {filters.page > 1 && <Link prefetch={false} href={href(filters.page - 1)}>Anterior</Link>}
      {" "}
      {filters.page < pageCount && <Link prefetch={false} href={href(filters.page + 1)}>Siguiente</Link>}
    </nav>
    <p>Las altas requieren correo verificado y asientos disponibles. Para cambiar jefaturas, utiliza Roles y jerarquías.</p>
  </main></LocalizedContent>;
}
