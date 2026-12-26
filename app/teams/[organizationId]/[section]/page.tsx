import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOrganization } from "../../../../lib/organization-server";
import { ORGANIZATION_ROLES } from "../../../../lib/organization-metrics";
import LocalizedContent from "../../../components/localization/server";
import PersonCard, {
  SkillBars,
} from "../../../components/enterprise/person-card";
import Organigram from "../../../components/enterprise/organigram";
import OrganizationCommand from '../../../components/enterprise/organization-command';
import PermissionsTable from "../../../components/enterprise/permissions-table";
import { readWorkspacePages } from "../../../../lib/workspace-pages";
import {roleTrainingEnabled} from '../../../../lib/role-training-server';
import TrainingTeam from '../../../components/enterprise/training-team';
import DraftCourseAssignment from '../../../components/enterprise/draft-course-assignment';
import {draftCoursesActive} from '../../../../lib/draft-course-assignment-policy';
import {toolLabsEnabled} from '../../../../lib/tool-labs';
import {Button,Checkbox,Select,TextField} from '../../../ui';
import styles from './sections.module.css';
const actions: Record<string, string> = {
  organization_created: "Organización creada",
  membership_updated: "Puesto y jerarquía actualizados",
  invitation_created: "Invitación creada",
  invitation_accepted: "Invitación aceptada",
  activity_assigned: "Aprendizaje asignado",
  job_title_updated: "Puesto de trabajo actualizado",
};
const leaders = ["owner", "admin", "manager", "supervisor"];
const titles: Record<string, string> = {
  people: "Personas",
  organization: "Organigrama",
  progress: "Avance",
  skills: "Fortalezas y áreas de mejora",
  assign: "Asignar aprendizaje",
  tasks: "Mis tareas",
  invite: "Invitar personas",
  permissions: "Puestos y permisos",
  modules: "Módulos",
  history: "Historial de cambios",
  billing: "Facturación",
};
export default async function TeamSection({
  params,
  searchParams,
}: {
  params: Promise<{ organizationId: string; section: string }>;
  searchParams: Promise<{ result?: string;periodo?:string }>;
}) {
  const { organizationId: org, section } = await params;
  if (!titles[section]) redirect("/dashboard");
  const allowed =
    ["tasks","invite"].includes(section)
      ? Object.keys(ORGANIZATION_ROLES)
      : section === "billing"
        ? ["owner"]
        : ["permissions", "modules", "history"].includes(section)
          ? ["owner", "admin"]
          : leaders;
  const d = await requireOrganization(org, allowed);
  if(section==="invite"&&!['owner','admin'].includes(d.own.role)){
    const {data:grants,error}=await d.supabase.from('organization_team_grants').select('team_id').eq('organization_id',org).eq('user_id',d.user.id).eq('can_invite',true).limit(1);
    if(error||!grants?.length)redirect('/dashboard');
  }
  const {data:inviteTeams}=section==='invite'?await d.supabase.from('organization_teams').select('id,name').eq('organization_id',org):{data:null};
  const team = d.people.filter((p) => p.user_id !== d.user.id);
  const own = d.people.find((p) => p.user_id === d.user.id);
  const rated = team.filter((p) => p.percent !== null);
  const avg = rated.length
    ? Math.round(rated.reduce((s, p) => s + (p.percent ?? 0), 0) / rated.length)
    : null;
  const skills = [
    ...new Set(team.flatMap((p) => p.competencies.map((c) => c.name))),
  ].map((name) => {
    const scores = team.flatMap((p) =>
      p.competencies
        .filter((c) => c.name === name && c.score !== null)
        .map((c) => c.score as number),
    );
    return {
      name,
      score: scores.length
        ? Math.round(scores.reduce((s, n) => s + n, 0) / scores.length)
        : null,
    };
  });
  const hidden = (action: string) => (
    <>
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="organization_id" value={org} />
    </>
  );
  const roles = (value = "learner") => (
    <Select label="Rol de acceso" name="role" defaultValue={value} options={Object.entries(ORGANIZATION_ROLES)
      .filter(([r]) => r !== "owner" || d.own.role === "owner")
      .map(([id, label]) => ({id,label}))}/>
  );
  const reports = (value: string | null = null, exclude?: string) => (
    <Select label="Reporta a" name="reports_to" defaultValue={value ?? ""} options={[
      {id:'',label:'Sin jefe directo'},
      ...d.directory.filter((p) => p.role !== "learner" && p.user_id !== exclude)
        .map((p) => ({id:p.user_id,label:p.display_name??'Persona'}))
    ]}/>
  );
  const query=await searchParams;
  const result = query.result;
  const commandPeriod=query.periodo==='30'||query.periodo==='90'?query.periodo:'all';
  let catalog: { id: number; title: string; type: string }[] = [];
  let catalogError = false;
  if (["assign", "modules"].includes(section)) {
    const r = await Promise.all(
      ["lessons", "level_exams", "level_projects"].map((table) =>
        readWorkspacePages<{ id: number; title: string }>((a, b) =>
          d.supabase
            .from(table)
            .select("id,title")
            .eq("status", "published")
            .order("id")
            .range(a, b),
        ),
      ),
    );
    catalogError = r.some((x) => x.error);
    catalog = r.flatMap((x, i) =>
      (x.data ?? []).map((a) => ({
        ...a,
        type: ["lesson", "exam", "project"][i],
      })),
    );
  }
  const taskLinks = new Map<string, string>();
  if (section === "tasks" && own?.tasks.length) {
    const [levels, lessons, exams, projects] = await Promise.all([
      d.supabase.from("levels").select("id,level_number"),
      d.supabase
        .from("lessons")
        .select("id,level_id,slug")
        .eq("status", "published"),
      d.supabase
        .from("level_exams")
        .select("id,level_id")
        .eq("status", "published"),
      d.supabase
        .from("level_projects")
        .select("id,level_id")
        .eq("status", "published"),
    ]);
    for (const t of own.tasks) {
      const a = (
        t.activity_type === "lesson"
          ? lessons.data
          : t.activity_type === "exam"
            ? exams.data
            : projects.data
      )?.find((x) => x.id === t.activity_id);
      const level = levels.data?.find((x) => x.id === a?.level_id);
      if (level && a)
        taskLinks.set(
          t.activity_key,
          `/learn/${level.level_number}/${t.activity_type === "lesson" ? ("slug" in a ? String(a.slug) : "") : t.activity_type}`,
        );
    }
  }
  const audit =
    section === "history"
      ? await readWorkspacePages<{
          id: string;
          action: string;
          created_at: string;
        }>((a, b) =>
          d.supabase
            .from("organization_audit_log")
            .select("id,action,created_at")
            .eq("organization_id", org)
            .order("created_at", { ascending: false })
            .order("id")
            .range(a, b),
        )
      : null;
  const managementRoster =
    section === "permissions"
      ? await readWorkspacePages<
          import("../../../../lib/organization-metrics").Member
        >((a, b) =>
          d.supabase
            .from("organization_memberships")
            .select("user_id,display_name,role,reports_to,active,job_title")
            .eq("organization_id", org)
            .order("user_id")
            .range(a, b),
        )
      : null;
  const invitations =
    section === "invite"
      ? await d.supabase
          .from("organization_invitations")
          .select("id,email,role,email_status")
          .eq("organization_id", org)
          .is("accepted_at", null).is("revoked_at",null).gt("expires_at",new Date().toISOString())
      : null;
  return (
    <LocalizedContent>
      <main className={`wrap ${styles.page} ${section==="organization"?"gx-organization-page":""}`}>
        <header className={styles.hero}><p className={styles.eyebrow}>EQUIPO · {section==='people'?'PERSONAS':titles[section]}</p><h1>
          {section === "people" ? (
            <>
              Hola, <span translate="no">{d.own.display_name}</span>
            </>
          ) : (
            titles[section]
          )}
        </h1><p>
          {section === "people" ? (
            "Así va tu equipo."
          ) : (
            <span translate="no">{d.organization.name}</span>
          )}
        </p></header>
        {result && (
          <p className={styles.status} role="status">
            {result === "saved"
              ? "Cambios guardados."
              : result === "mail_queued"
                ? "El proveedor aceptó el correo; la entrega al buzón no está confirmada."
                : result === "mail_failed"
                ? "Invitación preparada. El correo no está confirmado; comparte el enlace."
                : result === "invitation_pending"
                ? "Invitación preparada. Comparte el enlace con la persona; debe iniciar sesión con el correo invitado."
                : "No se pudo completar el cambio. Revisa permisos, roles y jefaturas."}
          </p>
        )}
        {["people", "progress"].includes(section) && (
          <>
            <div className={styles.metrics} aria-label="Resumen del equipo">
              <article className={styles.metric}>
                <strong>{team.length}</strong>
                <p>Personas a tu cargo</p>
              </article>
              <article className={styles.metric}>
                <strong>{avg === null ? "—" : avg + "%"}</strong>
                <p>Avance promedio</p>
              </article>
              <article className={`${styles.metric} ${styles.metricAlert}`}>
                <strong>{team.filter((p) => p.alert).length}</strong>
                <p>Con alerta</p>
              </article>
              <article className={styles.metric}>
                <strong>{team.reduce((s, p) => s + p.pending, 0)}</strong>
                <p>Tareas pendientes</p>
              </article>
            </div>
            {!team.length ? (
              <section className="card">
                <p>Aún no hay personas a tu cargo.</p>
                {["owner", "admin"].includes(d.own.role) && (
                  <Link
                    prefetch={false}
                    className="btn"
                    href={`/teams/${org}/invite`}
                  >
                    Invita a tu primera persona
                  </Link>
                )}
              </section>
            ) : (
              <div className={styles.peopleGrid}>
                {team.map((p) => (
                  <PersonCard key={p.user_id} person={p} org={org} />
                ))}
              </div>
            )}
            <nav className={styles.actions} aria-label="Acciones del equipo"><form action="/api/teams/manage" method="post">
              {hidden("refresh")}
              <Button variant="secondary" type="submit">
                Actualizar desde el aprendizaje registrado
              </Button>
            </form>
            <Link prefetch={false} className="btn" href={`/teams/${org}/monthly`}>Reporte mensual</Link>
            {toolLabsEnabled() && <Link prefetch={false} className="btn secondary" href={`/teams/${org}/labs`}>Avance en laboratorios</Link>}
            {toolLabsEnabled() && <Link prefetch={false} className="btn secondary" href={`/teams/${org}/skills`}>Avance por puesto</Link>}
            {toolLabsEnabled() && <Link prefetch={false} className="btn secondary" href={`/teams/${org}/onboarding`}>Onboarding del equipo</Link>}
            {["owner", "admin"].includes(d.own.role) && (
              <Link prefetch={false} className="btn secondary" href={`/bi/${org}`}>Business Intelligence</Link>
            )}
            <a className="btn secondary" href={`/api/teams/${org}/report`}>
              Descargar reporte CSV de mi alcance
            </a></nav>
          </>
        )}
        {section === "organization" &&
          ["owner", "admin"].includes(d.own.role) && (
            <Link
              prefetch={false}
              className="btn secondary"
              href={`/teams/${org}/permissions`}
            >
              Editar puestos y jerarquía
            </Link>
          )}
        {section==='organization'&&<OrganizationCommand organization={d} period={commandPeriod}/>}
        {section === "people" && (
          <Organigram
            members={d.directory}
            visible={d.people.map((p) => p.user_id)}
            user={d.user.id}
          />
        )}
        {["people", "skills"].includes(section) && (
          <section className="card">
            <h2>Competencias del equipo</h2>
            <SkillBars skills={skills} />
          </section>
        )}
        {roleTrainingEnabled()&&["people","skills"].includes(section)&&<TrainingTeam org={org} people={team}/>}
        {["people", "permissions"].includes(section) && (
          <PermissionsTable role={d.own.role} />
        )}
        {section === "permissions" && managementRoster?.error && (
          <p>No pudimos cargar el equipo</p>
        )}
        {section === "permissions" &&
          !managementRoster?.error &&
          (managementRoster?.data ?? [])
            .filter((p) => d.own.role === "owner" || p.role !== "owner")
            .map((p) => (
              <section className="card" key={p.user_id}>
                <h2 translate="no">{p.display_name}</h2>
                <form action="/api/teams/manage" method="post">
                  {hidden("member")}
                  <input type="hidden" name="user_id" value={p.user_id} />
                  {roles(p.role)}
                  {reports(p.reports_to, p.user_id)}
                  <TextField label="Puesto de trabajo" name="job_title" defaultValue={p.job_title ?? ""} maxLength={120}/>
                  <Checkbox name="active" value="1" defaultSelected={p.active}>Acceso activo</Checkbox>
                  <Button type="submit">Guardar rol y jefe</Button>
                </form>
              </section>
            ))}
        {section === "tasks" && (
          <section className="card">
            {!own?.tasks.length ? (
              <p>Sin tareas asignadas</p>
            ) : (
              <ul>
                {own.tasks.map((t) => (
                  <li key={t.activity_key}>
                    {taskLinks.has(t.activity_key) ? (
                      <Link
                        prefetch={false}
                        href={taskLinks.get(t.activity_key)!}
                      >
                        <span>{t.title}</span>
                      </Link>
                    ) : (
                      <span>{t.title}</span>
                    )}{" "}
                    · <span translate="no">{t.competency}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {section === "assign" && (
          <section className="card">
            <form action="/api/teams/manage" method="post">
              {hidden("assign")}
              <Select label="Persona" name="user_id" mark="required" options={d.people.map((p) => ({id:p.user_id,label:p.display_name??'Persona'}))}/>
              {catalogError ? (
                <p>No pudimos cargar el catálogo; recarga antes de asignar.</p>
              ) : (
                <Select label="Actividad publicada" name="activity_key" mark="required" defaultValue="" options={[
                  {id:'',label:'Elige una actividad',disabled:true},
                  ...catalog.map((a) => ({id:`${a.type}:${a.id}`,label:a.title}))
                ]}/>
              )}
              <TextField label="Competencia a practicar" name="competency" maxLength={80} isRequired/>
              <Button type="submit" disabled={catalogError || !catalog.length}>Asignar actividad</Button>
            </form>
            <p>
              Asignar una actividad no cambia el plan ni desbloquea contenido
              fuera de sus derechos actuales.
            </p>
          </section>
        )}
        {section==='assign'&&draftCoursesActive()&&<DraftCourseAssignment org={org} target={null} teams={(await d.supabase.from('organization_teams').select('id,name').eq('organization_id',org)).data??[]}/>}
        {section === "invite" && (
          <section className="card">
            <p>
              La persona debe registrarse y confirmar el correo invitado.
              Comparte el enlace de incorporación; cada persona conserva su
              contraseña privada.
            </p>
            <form action="/api/teams/manage" method="post">
              {hidden("invite")}
              <TextField label="Correo" name="email" type="email" inputMode="email" maxLength={200} isRequired/>
              <TextField label="Puesto actual del empleado" name="job_title" minLength={2} maxLength={120} placeholder="Ej. Analista de cuentas" isRequired/>
              <TextField label="Puesto objetivo de desarrollo" mark="optional" name="career_target_title" minLength={2} maxLength={120} placeholder="Ej. Account Manager"/>
              <p className="muted">El puesto actual no equivale al rol de acceso; el objetivo es una aspiración, no un ascenso.</p>
              {['owner','admin'].includes(d.own.role)?roles():<input type="hidden" name="role" value="learner"/>}
              {reports()}
              <Select label="Equipo interno" name="team_id" mark={!['owner','admin'].includes(d.own.role)?'required':undefined} defaultValue="" options={[{id:'',label:'Sin equipo interno'},...(inviteTeams??[]).map(t=>({id:t.id,label:t.name}))]}/>
              <Button type="submit">Preparar invitación</Button>
            </form>
            {invitations?.error ? (
              <p>No pudimos cargar las invitaciones.</p>
            ) : (
              <ul>
                {invitations?.data?.map((i) => (
                  <li key={i.id}>
                    <span translate="no">{i.email}</span> · {i.email_status==='queued'?'Correo aceptado por el proveedor':'Enlace preparado; entrega de correo sin confirmar'} ·{" "}
                    <Link prefetch={false} href={`/teams/join?id=${i.id}`}>
                      Abrir incorporación
                    </Link>
                    <form action="/api/company/manage" method="post"><input type="hidden" name="action" value="revoke"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="invitation_id" value={i.id}/><Button variant="danger" type="submit">Revocar invitación</Button></form>
                    {i.email_status!=='queued'&&<form action="/api/company/manage" method="post"><input type="hidden" name="action" value="retry_invite"/><input type="hidden" name="organization_id" value={org}/><input type="hidden" name="invitation_id" value={i.id}/><Button variant="secondary" type="submit">Reintentar correo</Button></form>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {section === "modules" && (
          <section className="card">
            <p>
              Catálogo publicado. Los permisos y límites de cada plan se
              conservan.
            </p>
            {catalogError ? (
              <p>No pudimos cargar el catálogo; recarga antes de asignar.</p>
            ) : (
              <ul>
                {catalog.map((a) => (
                  <li key={a.type + a.id}>{a.title}</li>
                ))}
              </ul>
            )}
          </section>
        )}
        {section === "history" && (
          <section className="card">
            {audit?.error ? (
              <p>No pudimos cargar el historial.</p>
            ) : !audit?.data?.length ? (
              <p>Aún no hay cambios registrados.</p>
            ) : (
              <div className="vivo-table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Fecha</th>
                      <th>Cambio</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.data.map((a) => (
                      <tr key={a.id}>
                        <td>
                          <time dateTime={a.created_at}>
                            {a.created_at.slice(0, 10)}
                          </time>
                        </td>
                        <td>{actions[a.action] ?? "Cambio registrado"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        {section === "billing" && (
          <section className="card">
            <p>
              Esta organización aún no tiene una cuenta de facturación
              vinculada.
            </p>
            <p>La suscripción personal se administra por separado.</p>
            <Link prefetch={false} className="btn secondary" href="/profile">
              Ver mi suscripción personal
            </Link>
          </section>
        )}
      </main>
    </LocalizedContent>
  );
}

