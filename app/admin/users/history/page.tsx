import Link from "next/link";
import { redirect } from "next/navigation";
import LocalizedContent from "../../../components/localization/server";
import { createAdminSupabase, requireOwner } from "../../../../lib/admin";
import { createServerSupabase } from "../../../../lib/supabase-server";

const PAGE_SIZE = 25;

type HistoryPageProps = {
  searchParams: Promise<{ page?: string }>;
};

function pageNumber(input?: string) {
  if (!input || !/^[1-9]\d{0,5}$/.test(input)) return 1;
  return Math.max(1, Math.min(Number(input), 100000));
}

function displayDate(date?: string | null) {
  if (!date) return "Sin fecha";
  const timestamp = new Date(date);
  if (Number.isNaN(timestamp.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-MX", {
    dateStyle: "medium",
    timeZone: "America/Mexico_City",
  }).format(timestamp);
}

export default async function HistoricalUsersPage({ searchParams }: HistoryPageProps) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  try {
    await requireOwner(user.id);
  } catch {
    redirect("/dashboard");
  }

  const requestedPage = pageNumber((await searchParams).page);
  const admin = createAdminSupabase();
  const { count, error: countError } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .not("deleted_at", "is", null);

  if (countError) throw new Error("No se pudo consultar el total del historial");

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(requestedPage, totalPages);
  const { data: records, error } = await admin
    .from("profiles")
    .select("id,full_name,role,status,plan_name,created_at,deleted_at")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (error) throw new Error("No se pudo consultar el historial");

  return (
    <LocalizedContent>
      <main className="wrap admin-workspace">
        <p><Link href="/admin">Administración</Link> / Historial de usuarios</p>
        <div className="nav">
          <div>
            <span className="pill">Solo propietario · Consulta</span>
            <h1>Historial de cuentas eliminadas</h1>
            <p className="muted">Archivo separado de las cuentas vigentes. Los datos personales eliminados permanecen anonimizados; aquí no se puede reactivar ni editar ninguna cuenta.</p>
          </div>
        </div>
        <section className="card" aria-label="Resumen del historial">
          <div className="muted">Registros eliminados</div>
          <div className="stat">{total}</div>
          <p className="muted">Estos registros no forman parte de los usuarios activos, clientes ni asientos disponibles.</p>
        </section>
        <section className="card" aria-label="Registros históricos">
          <h2>Archivo de registros</h2>
          {records?.length ? (
            <div className="admin-users">
              {records.map((record) => (
                <article key={record.id} className="admin-user">
                  <div>
                    <h3>{record.full_name && record.full_name !== "Usuario eliminado" ? record.full_name : "Usuario eliminado"}</h3>
                    <dl>
                      <div><dt>Alta</dt><dd>{displayDate(record.created_at)}</dd></div>
                      <div><dt>Eliminación</dt><dd>{displayDate(record.deleted_at)}</dd></div>
                      <div><dt>Último plan</dt><dd>{record.plan_name ?? "—"}</dd></div>
                      <div><dt>Estado</dt><dd>{record.status ?? "—"}</dd></div>
                    </dl>
                    <p className="muted" style={{fontSize: "0.85rem"}}>Referencia técnica: <code>{record.id}</code></p>
                  </div>
                </article>
              ))}
            </div>
          ) : <p className="muted">Todavía no hay registros eliminados.</p>}
        </section>
        <nav aria-label="Paginación del historial" className="admin-links">
          {page > 1 && <Link className="btn secondary" href={`/admin/users/history?page=${page - 1}`}>Anterior</Link>}
          <span className="muted">Página {page} de {totalPages}</span>
          {page < totalPages && <Link className="btn secondary" href={`/admin/users/history?page=${page + 1}`}>Siguiente</Link>}
        </nav>
        <p className="muted">Este archivo es de solo lectura; no se muestran correos eliminados ni se recuperan datos anonimizados.</p>
      </main>
    </LocalizedContent>
  );
}
