import Link from "next/link";
import { notFound } from "next/navigation";
import { asistenciaContext } from "../../../lib/time-tracking/page-context";
import { mexicanLaborLimits } from "../../../lib/time-tracking/mx-compliance";
import { ComplianceControls } from "./controls";
import s from "../asistencia.module.css";

export const dynamic = "force-dynamic";

export default async function CumplimientoPage({ searchParams }: { searchParams: Promise<{ empresa?: string }> }) {
  const { empresa } = await searchParams;
  const ctx = await asistenciaContext(empresa);
  if (!ctx) notFound();
  const { supabase, organizationId: org, employeeId, isAdmin, timeZone } = ctx;
  const [{ data: notice }, { data: myAcknowledgements }, { data: exports }, { data: employees }, { data: acknowledgements }] = await Promise.all([
    supabase.from("tt_mx_attendance_notices").select("id,notice_text,notice_sha256,issued_at").eq("organization_id",org)
      .order("issued_at",{ascending:false}).order("id",{ascending:false}).limit(1).maybeSingle(),
    employeeId ? supabase.from("tt_mx_attendance_acknowledgements").select("id,notice_id,accepted_at").eq("organization_id",org)
      .eq("employee_id",employeeId).order("accepted_at",{ascending:false}).limit(10) : Promise.resolve({data:[] as { id:string;notice_id:string;accepted_at:string }[]}),
    isAdmin ? supabase.from("tt_mx_inspection_exports").select("id,from_date,to_date,csv_sha256,pdf_sha256,row_count,generated_at")
      .eq("organization_id",org).order("generated_at",{ascending:false}).limit(10) : Promise.resolve({data:[] as {id:string;from_date:string;to_date:string;csv_sha256:string;pdf_sha256:string;row_count:number;generated_at:string}[]}),
    isAdmin ? supabase.from("tt_employees").select("id,active").eq("organization_id",org).eq("active",true) : Promise.resolve({data:[] as {id:string;active:boolean}[]}),
    isAdmin && notice ? supabase.from("tt_mx_attendance_acknowledgements").select("employee_id,notice_id")
      .eq("organization_id",org).eq("notice_id",notice.id) : Promise.resolve({data:[] as {employee_id:string;notice_id:string}[]}),
  ]);
  const isAccepted = Boolean(notice && (myAcknowledgements ?? []).some(x=>x.notice_id === notice.id));
  const acceptedIds = new Set((acknowledgements ?? []).map(x=>x.employee_id));
  const acceptedActive = (employees ?? []).filter(e=>acceptedIds.has(e.id)).length;
  const currentYear = Number(new Intl.DateTimeFormat("en-US",{timeZone,year:"numeric"}).format(new Date()));

  return (
    <main className={s.page}>
      <section className={s.hero}>
        <p className={s.eyebrow}>Asistencia · {ctx.organizationName}</p>
        <h1>Cumplimiento laboral México</h1>
        <p className={s.lead}>Registros electrónicos, evidencia de acuerdos y preparación de expedientes para inspección. Esta herramienta NO es una certificación de la STPS.</p>
        <p className={s.row} style={{marginTop:12}}>
          <Link className={s.btnGhost} href={"/asistencia?empresa="+org}>Mi asistencia</Link>
          {isAdmin && <Link className={s.btnGhost} href={"/asistencia/configuracion?empresa="+org}>Configurar políticas</Link>}
        </p>
      </section>

      <section className={s.panel}>
        <h2>Calendario legal mexicano</h2>
        <p className={s.muted}>Reducción gradual según la reforma publicada el 1 de mayo de 2026. Los cálculos se hacen según la fecha local de cada turno. Configuraciones empresariales más protectoras se conservan.</p>
        <div className={s.tableWrap}><table className={s.table}><thead><tr><th>Año</th><th>Ordinaria máxima/semana</th><th>Extra con prima doble/semana</th><th>Periodo</th></tr></thead>
          <tbody>{[2026,2027,2028,2029,2030].map(year=>{const l=mexicanLaborLimits(year+"-07-01"); return <tr key={year}>
            <td>{year}</td><td>{l.ordinaryWeeklyMinutes/60} h</td><td>{l.doubleOvertimeWeeklyMinutes/60} h</td><td>{year===currentYear?"Vigente":"Referencia por fecha"}</td>
          </tr>})}</tbody></table></div>
        <p className={s.muted}>Fuente: DOF 01/05/2026, artículos 59, 66, 68, 132 fracción XXXIV y transitorios. Las disposiciones generales de la STPS se incorporarán cuando se publiquen.</p>
      </section>

      <section className={s.panel}>
        <h2>Aviso y aceptación individual del registro electrónico</h2>
        <p className={s.muted}>La publicación del aviso por la empresa y su aceptación expresa por cada persona quedan en evidencias inmutables. Esto no acredita por sí solo la validez jurídica de todos los acuerdos laborales.</p>
        {notice ? <>
          <p className={s.muted}>Versión: {notice.id} · Publicado: {new Date(notice.issued_at).toLocaleString("es-MX",{timeZone})}</p>
          <p className={s.muted}>SHA-256: {notice.notice_sha256}</p>
          <div style={{whiteSpace:"pre-wrap"}}>{notice.notice_text}</div>
          {employeeId && <ComplianceControls organizationId={org} noticeId={notice.id} accepted={isAccepted} mode="accept" />}
          {isAdmin && <p className={s.muted}>Aceptaciones del aviso vigente: {acceptedActive} de {(employees ?? []).length} empleados activos. No se genera aceptación automática.</p>}
        </> : <p className={s.empty}>Todavía no se publicó un aviso. El empleado no puede aceptar uno inexistente.</p>}
        {isAdmin && <ComplianceControls organizationId={org} mode="publish" />}
      </section>

      {isAdmin && <section className={s.panel}>
        <h2>Expediente para inspección laboral</h2>
        <p className={s.muted}>Genera un CSV de marcas originales, jornadas calculadas, auditorías y aceptación del aviso vigente. Descarga también un PDF resumen vinculado al SHA-256 del CSV. Las exportaciones se conservan sin modificación.</p>
        <ComplianceControls organizationId={org} mode="export" />
        <h3 style={{marginTop:20}}>Últimos expedientes generados</h3>
        {!exports?.length ? <p className={s.empty}>No hay expedientes generados.</p> : <ul className={s.list}>
          {exports.map(x=><li key={x.id}>
            <div><span className={s.name}>{x.from_date} – {x.to_date}</span>
              <p className={s.muted}>{x.row_count} filas · {new Date(x.generated_at).toLocaleString("es-MX",{timeZone})} · SHA-256 {x.csv_sha256.slice(0,16)}…</p>
              <ComplianceControls organizationId={org} mode="retrieve" exportId={x.id}/>
            </div>
          </li>)}
        </ul>}
      </section>}
    </main>
  );
}