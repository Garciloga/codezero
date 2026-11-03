"use client";
import { useState, useRef, type FormEvent } from "react";
import {
  CONNECTIONS,
  STAGE_LABELS,
  INTERVIEW_KINDS,
  INTERVIEW_STATUS,
  DOCUMENT_KINDS,
  PRIVACY_KINDS,
  PRIVACY_STATUS,
  latestPreferences,
  skillGaps,
  type PortalData,
  type Experience,
  type PreferenceScope,
  type concierge,
} from "../../../../lib/talent/candidate/model";
import styles from "./portal.module.css";
import dynamic from "next/dynamic";
const CandidateOffers=dynamic(()=>import("../../[organizationId]/hiring/workbench"));
const tabs = [
  "Mi perfil",
  "Oportunidades",
  "Mis postulaciones",
  "Ofertas",
  "Entrevistas y casos",
  "Documentos",
  "Career Concierge",
  "Comunicaciones",
  "Privacidad",
] as const;
type Tab = (typeof tabs)[number];
const date = (value: string) =>
  new Date(value).toLocaleString("es", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }) + " UTC";
const errors: Record<string, string> = {
  TALENT_FORBIDDEN: "No tienes acceso o tu sesión ha caducado.",
  TALENT_DISABLED: "El portal no está disponible.",
  TALENT_NOT_FOUND: "No encontramos el recurso. Actualiza la página.",
  TALENT_IDEMPOTENCY_CONFLICT: "Ya existe una postulación o entrega activa.",
  TALENT_VERSION_CONFLICT:
    "El registro cambió o el documento está asociado a una entrega.",
  RATE_LIMITED: "Espera un minuto antes de volver a intentarlo.",
};
export default function CandidatePortal({
  organizationId,
  initial,
}: {
  organizationId: string;
  initial: PortalData;
}) {
  const [data, setData] = useState(initial),
    [tab, setTab] = useState<Tab>("Mi perfil"),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState("");
  const [query, setQuery] = useState(""),
    [modality, setModality] = useState(""),
    [selected, setSelected] = useState("");
  const [coach, setCoach] = useState<ReturnType<typeof concierge> | null>(null);
  const retry=useRef<{operation:string;payload:Record<string,unknown>;file?:File}|null>(null);
  const endpoint = `/api/talent/candidate/${organizationId}`;
  const preferences = latestPreferences(data.preferences);
  async function run(
    operation: string,
    payload: Record<string, unknown> = {},
    file?: File,
  ) {
    if (busy) return null;
    setBusy(true);
    setStatus("");
    retry.current={operation,payload,file};
    try {
      const body = new FormData();
      body.set("operation", operation);
      body.set("payload", JSON.stringify(payload));
      if (file) body.set("file", file);
      const response = await fetch(endpoint, { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (operation === "concierge") {
        setCoach(result);
        return result;
      }
      if (operation === "connect") {
        window.location.assign(result.href);
        return result;
      }
      const refresh = await fetch(endpoint, { cache: "no-store" });
      if (!refresh.ok) throw new Error("TALENT_NOT_FOUND");
      setData(await refresh.json());
      retry.current=null;
      setStatus("Cambios guardados.");
      return result;
    } catch (error) {
      setStatus(
        errors[error instanceof Error ? error.message : ""] ??
          "No pudimos completar la acción. Revisa los datos y vuelve a intentarlo.",
      );
      return null;
    } finally {
      setBusy(false);
    }
  }
  function submit(
    event: FormEvent<HTMLFormElement>,
    operation: string,
    transform?: (form: FormData) => Record<string, unknown>,
  ) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return run(
      operation,
      transform ? transform(form) : Object.fromEntries(form),
    );
  }
  const profile = data.profile;
  return (
    <main className={styles.portal} aria-busy={busy}>
      <a href="#candidate-content" className={styles.skip}>
        Saltar al contenido
      </a>
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>GARCILOGA / TALENT</p>
          <h1>Tu carrera, con dirección.</h1>
          <p>
            Un espacio para tus oportunidades, tus evidencias y tu próximo paso.
          </p>
        </div>
        <a href="/inicio">Volver a Garciloga ↗</a>
      </header>
      {data.developmentEnabled&&<a href={`/talent/desarrollo?organization_id=${organizationId}`}>Abrir incorporación y Academia</a>}
      {retry.current&&!busy&&<button onClick={()=>{const pending=retry.current;if(pending)void run(pending.operation,pending.payload,pending.file);}}>Reintentar última acción</button>}
      <p className={styles.status} role="status" aria-live="polite">
        {busy ? "Guardando…" : status}
      </p>
      {!profile ? (
        <section className={styles.card}>
          <h2>Activa tu perfil de candidato</h2>
          <p>
            Tu cuenta está confirmada. Tu perfil y tus documentos serán
            privados. Cada postulación pedirá autorización para procesar tus
            datos y compartir tu candidatura.
          </p>
          <form onSubmit={(e) => void submit(e, "enroll")}>
            <label>
              Nombre profesional
              <input
                name="full_name"
                required
                maxLength={160}
                autoComplete="name"
              />
            </label>
            <button disabled={busy}>Activar mi perfil</button>
          </form>
          <a href="/privacy">Aviso de privacidad</a>
        </section>
      ) : (
        <>
          <nav className={styles.nav} aria-label="Portal de candidato">
            {tabs.map((t) => (
              <button
                key={t}
                type="button"
                aria-current={tab === t ? "page" : undefined}
                onClick={() => {
                  setTab(t);
                  setStatus("");
                }}
              >
                {t}
              </button>
            ))}
          </nav>
          <div id="candidate-content" tabIndex={-1} className={styles.content}>
            <section className={styles.summary}>
              <h2>{tab}</h2>
              <p>
                {profile.full_name} · {data.applications.length} postulaciones ·{" "}
                {profile.skills.length} habilidades declaradas
              </p>
            </section>
            {tab === "Mi perfil" && (
              <ProfileForm
                key={profile.candidate_id}
                profile={profile}
                busy={busy}
                save={(value) => run("profile", value)}
              />
            )}
            {tab === "Oportunidades" && (
              <>
                <div className={styles.filters}>
                  <label>
                    Buscar vacantes
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      type="search"
                      placeholder="Puesto o habilidad"
                    />
                  </label>
                  <label>
                    Modalidad
                    <select
                      value={modality}
                      onChange={(e) => setModality(e.target.value)}
                    >
                      <option value="">Todas</option>
                      <option value="remote">Remoto</option>
                      <option value="hybrid">Híbrido</option>
                      <option value="onsite">Presencial</option>
                    </select>
                  </label>
                </div>
                <div className={styles.grid}>
                  {data.vacancies
                    .filter(
                      (v) =>
                        (!modality || v.modality === modality) &&
                        `${v.title} ${v.description} ${v.required_skills.join(" ")}`
                          .toLowerCase()
                          .includes(query.toLowerCase()),
                    )
                    .map((v) => {
                      const applied = data.applications.some(
                        (a) =>
                          a.vacancy_id === v.vacancy_id &&
                          !["withdrawn", "rejected"].includes(a.stage),
                      );
                      return (
                        <article className={styles.card} key={v.vacancy_id}>
                          <p className={styles.eyebrow}>
                            {v.modality === "remote"
                              ? "Remoto"
                              : v.modality === "hybrid"
                                ? "Híbrido"
                                : "Presencial"}{" "}
                            · {v.location}
                          </p>
                          <h3>{v.title}</h3>
                          <p className={styles.pre}>{v.description}</p>
                          <p>
                            Habilidades:{" "}
                            {v.required_skills.join(", ") ||
                              "Sin requisitos publicados"}
                          </p>
                          <p>
                            Por explorar:{" "}
                            {skillGaps(profile.skills, v.required_skills).join(
                              ", ",
                            ) || "Sin brechas declaradas"}
                          </p>
                          <form
                            onSubmit={(e) =>
                              void submit(e, "apply", (f) => ({
                                vacancy_id: v.vacancy_id,
                                processing: f.get("processing") === "on",
                                sharing: f.get("sharing") === "on",
                              }))
                            }
                          >
                            <label className={styles.check}>
                              <input
                                type="checkbox"
                                name="processing"
                                required
                                disabled={applied}
                              />
                              Autorizo el tratamiento de mis datos para esta
                              postulación.
                            </label>
                            <label className={styles.check}>
                              <input
                                type="checkbox"
                                name="sharing"
                                required
                                disabled={applied}
                              />
                              Autorizo compartir mi candidatura con la empresa
                              de esta vacante. Mis datos educativos y documentos
                              privados no se comparten automáticamente.
                            </label>
                            <button disabled={busy || applied}>
                              {applied ? "Ya te postulaste" : "Postularme"}
                            </button>
                          </form>
                        </article>
                      );
                    })}
                </div>
                {data.vacancies.length === 0 && (
                  <Empty>
                    Cuando se publiquen vacantes autorizadas aparecerán aquí.
                  </Empty>
                )}
              </>
            )}
            {tab === "Mis postulaciones" && (
              <div className={styles.grid}>
                {data.applications.length === 0 && (
                  <Empty>
                    Todavía no tienes postulaciones. Explora las oportunidades
                    disponibles.
                  </Empty>
                )}
                {[...data.applications]
                  .sort((a, b) => b.created_at.localeCompare(a.created_at))
                  .map((a) => (
                    <article className={styles.card} key={a.id}>
                      <h3>
                        {data.vacancies.find(
                          (v) => v.vacancy_id === a.vacancy_id,
                        )?.title ?? "Vacante no publicada actualmente"}
                      </h3>
                      <p className={styles.badge}>{STAGE_LABELS[a.stage]}</p>
                      <p>Postulación: {date(a.created_at)}</p>
                      <p>Última actualización: {date(a.updated_at)}</p>
                      <p>
                        El estado refleja el proceso registrado; las decisiones
                        corresponden al equipo humano.
                      </p>
                      {!["withdrawn", "rejected", "hired"].includes(
                        a.stage,
                      ) && (
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                "¿Quieres retirar esta postulación? Quedará en tu historial.",
                              )
                            )
                              void run("withdraw", { id: a.id,expectedVersion:a.version,requestId:crypto.randomUUID() });
                          }}
                        >
                          Retirar postulación
                        </button>
                      )}
                    </article>
                  ))}
              </div>
            )}
            {tab === "Ofertas" && (data.offersEnabled?<CandidateOffers organizationId={organizationId} candidateOnly embedded/>:<p>Las ofertas aparecerán cuando el equipo habilite este espacio.</p>)}
            {tab === "Entrevistas y casos" && (
              <div className={styles.grid}>
                <section className={styles.card}>
                  <h3>Tus entrevistas</h3>
                  {data.interviews.length === 0 && (
                    <p>Aún no hay invitaciones.</p>
                  )}
                  {data.interviews.map((i) => (
                    <article className={styles.item} key={i.id}>
                      <h4>
                        Entrevista · {INTERVIEW_KINDS[i.kind] ?? "Entrevista"}
                      </h4>
                      <p>
                        {date(i.scheduled_at)} · {i.duration_minutes} minutos
                      </p>
                      <p>Estado: {INTERVIEW_STATUS[i.status] ?? "Pendiente"}</p>
                      <p>
                        Las horas se muestran en UTC. Confirma con el equipo la
                        hora de tu localidad.
                      </p>
                    </article>
                  ))}
                </section>
                <section className={styles.card}>
                  <h3>Casos prácticos</h3>
                  {data.tasks.length === 0 && <p>No tienes casos asignados.</p>}
                  {data.tasks.map((t) => {
                    const submission = data.submissions.find(
                        (s) => s.task_id === t.id,
                      ),
                      expired =
                        t.due_at && new Date(t.due_at).getTime() < Date.now();
                    return (
                      <article className={styles.item} key={t.id}>
                        <h4>{t.title}</h4>
                        <p className={styles.pre}>{t.instructions}</p>
                        <p>
                          {t.due_at
                            ? `Entrega hasta ${date(t.due_at)}`
                            : "Sin fecha límite"}
                        </p>
                        {submission ? (
                          <>
                            <p className={styles.badge}>
                              Entregado · {date(submission.submitted_at)}
                            </p>
                            <p className={styles.pre}>{submission.response}</p>
                          </>
                        ) : t.closed || expired ? (
                          <p>
                            Entrega cerrada. Contacta al equipo si necesitas
                            ayuda.
                          </p>
                        ) : (
                          <form
                            onSubmit={(e) =>
                              void submit(e, "submit", (f) => ({
                                task_id: t.id,
                                response: f.get("response"),
                                document_id: f.get("document_id"),
                              }))
                            }
                          >
                            <label>
                              Tu respuesta
                              <textarea
                                name="response"
                                required
                                maxLength={12000}
                              />
                            </label>
                            <label>
                              Evidencia opcional (se compartirá con el equipo
                              revisor)
                              <select name="document_id">
                                <option value="">Sin archivo</option>
                                {data.documents.map((d) => (
                                  <option key={d.id} value={d.id}>
                                    {d.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <button disabled={busy}>Entregar caso</button>
                          </form>
                        )}
                      </article>
                    );
                  })}
                </section>
              </div>
            )}
            {tab === "Documentos" && (
              <div className={styles.grid}>
                <section className={styles.card}>
                  <h3>Tus evidencias, protegidas</h3>
                  <p>
                    PDF de hasta 5 MB. Solo tú puedes acceder a tus archivos
                    privados. Si adjuntas uno a un caso, autorizas su lectura
                    por el equipo revisor. No incluyas datos confidenciales de
                    terceros.
                  </p>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget),
                        file = f.get("file");
                      if (file instanceof File)
                        void run("upload", { kind: f.get("kind") }, file);
                    }}
                  >
                    <label>
                      Tipo de evidencia
                      <select name="kind">
                        <option value="cv">CV</option>
                        <option value="certificate">Certificado</option>
                        <option value="portfolio">Portafolio</option>
                        <option value="work_sample">Caso práctico</option>
                      </select>
                    </label>
                    <label>
                      Archivo PDF
                      <input
                        name="file"
                        type="file"
                        accept="application/pdf,.pdf"
                        required
                      />
                    </label>
                    <button disabled={busy}>Guardar documento privado</button>
                  </form>
                </section>
                <section className={styles.card}>
                  <h3>Documentos guardados</h3>
                  {data.documents.length === 0 && (
                    <p>Aún no has cargado documentos.</p>
                  )}
                  {data.documents.map((d) => (
                    <article className={styles.item} key={d.id}>
                      <h4>{d.name}</h4>
                      <p>
                        {DOCUMENT_KINDS[d.kind] ?? "Documento"} ·{" "}
                        {date(d.created_at)}
                      </p>
                      <a href={`${endpoint}?document=${d.id}`}>Descargar</a>
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (window.confirm(`¿Eliminar ${d.name}?`))
                            void run("deleteDocument", { id: d.id });
                        }}
                      >
                        Eliminar
                      </button>
                    </article>
                  ))}
                </section>
              </div>
            )}
            {tab === "Career Concierge" && (
              <section className={styles.card}>
                <p className={styles.eyebrow}>CRECIMIENTO CON CRITERIO</p>
                <h3>Prepara tu siguiente conversación</h3>
                <p>
                  La postulación no tiene coste. Esta orientación no incluye
                  servicios de representación ni coaching de pago. Guías
                  prácticas basadas en lo que declaras. No evalúan tu
                  empleabilidad ni garantizan un puesto.
                </p>
                <label>
                  Puesto de referencia
                  <select
                    value={selected}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    <option value="">Orientación general</option>
                    {data.vacancies.map((v) => (
                      <option key={v.vacancy_id} value={v.vacancy_id}>
                        {v.title}
                      </option>
                    ))}
                  </select>
                </label>
                <div className={styles.actions}>
                  {[
                    ["interview", "Preparar entrevista"],
                    ["case", "Practicar un caso"],
                    ["career", "Explorar crecimiento"],
                  ].map(([mode, label]) => (
                    <button
                      disabled={busy}
                      key={mode}
                      onClick={() =>
                        void run("concierge", { mode, vacancy_id: selected })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {coach && (
                  <div aria-live="polite">
                    <h4>Tu guía de práctica</h4>
                    <ol>
                      {coach.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                    <h4>Brechas de competencias declaradas</h4>
                    <p>
                      {coach.gaps.join(", ") ||
                        "Selecciona una vacante con requisitos para comparar tus habilidades."}
                    </p>
                    {coach.learning.map((l) => (
                      <article key={l.skill} className={styles.item}>
                        <h4>Ruta sugerida · {l.skill}</h4>
                        <ol>
                          {l.steps.map((s) => (
                            <li key={s}>{s}</li>
                          ))}
                        </ol>
                      </article>
                    ))}
                    <p>{coach.disclaimer}</p>
                  </div>
                )}
                <h4>Conecta tu recorrido</h4>
                <p>
                  Autoriza cada conexión en Privacidad. Estas conexiones abren
                  tus espacios personales; no importan ni envían tu desempeño
                  educativo al reclutador.
                </p>
                {Object.entries(CONNECTIONS).map(([scope, c]) => (
                  <button
                    key={scope}
                    disabled={busy || !preferences[scope as PreferenceScope]}
                    onClick={() => void run("connect", { scope })}
                  >
                    Abrir {c.label}
                    {!preferences[scope as PreferenceScope]
                      ? " · requiere autorización"
                      : ""}
                  </button>
                ))}
              </section>
            )}
            {tab === "Comunicaciones" && (
              <section className={styles.card}>
                <h3>Conversaciones con el equipo</h3>
                <p>
                  Este buzón contiene únicamente comunicaciones dirigidas a ti.
                  Las notificaciones externas opcionales requieren autorización
                  en Privacidad.
                </p>
                {data.messages.length === 0 && <p>Aún no hay mensajes.</p>}
                {[...data.messages]
                  .sort((a, b) => a.created_at.localeCompare(b.created_at))
                  .map((m) => (
                    <article key={m.id} className={styles.item}>
                      <strong>
                        {m.direction === "candidate" ? "Tú" : "Equipo Talent"}
                      </strong>
                      <p className={styles.pre}>{m.body}</p>
                      <small>{date(m.created_at)}</small>
                    </article>
                  ))}
                <form onSubmit={(e) => void submit(e, "message")}>
                  <label>
                    Mensaje al equipo
                    <textarea name="body" required maxLength={4000} />
                  </label>
                  <button disabled={busy}>Enviar al buzón del equipo</button>
                </form>
                <p>
                  El envío registra el mensaje en Talent; no es un chat en
                  tiempo real.
                </p>
              </section>
            )}
            {tab === "Privacidad" && (
              <div className={styles.grid}>
                <section className={styles.card}>
                  <h3>Tú decides qué conectar</h3>
                  <p>
                    No se comparte automáticamente tu desempeño educativo. Cada
                    autorización se registra y se puede revocar.
                  </p>
                  {Object.entries(CONNECTIONS).map(([scope, c]) => (
                    <label key={scope} className={styles.check}>
                      <input
                        type="checkbox"
                        checked={!!preferences[scope as PreferenceScope]}
                        disabled={busy}
                        onChange={(e) =>
                          void run("preference", {
                            scope,
                            granted: e.target.checked,
                          })
                        }
                      />
                      Autorizar acceso desde el portal a {c.label}
                    </label>
                  ))}
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={!!preferences.communications}
                      disabled={busy}
                      onChange={(e) =>
                        void run("preference", {
                          scope: "communications",
                          granted: e.target.checked,
                        })
                      }
                    />
                    Autorizar comunicaciones externas opcionales del proceso
                  </label>
                  <p>
                    Revocar una conexión bloquea su acceso desde este portal. No
                    elimina tus datos en el servicio conectado.
                  </p>
                  <h4>Consentimientos de contratación</h4>
                  {[
                    ["processing", "Tratamiento para contratación"],
                    [
                      "sharing_with_client",
                      "Compartir candidatura con la empresa",
                    ],
                    ["talent_pool", "Bolsa de talento"],
                    ["assessments", "Evaluaciones"],
                    ["marketing", "Marketing"],
                  ].map(([purpose, label]) => (
                    <label className={styles.check} key={purpose}>
                      <input
                        type="checkbox"
                        checked={
                          data.consents.find((c) => c.purpose === purpose)
                            ?.granted ?? false
                        }
                        disabled={busy}
                        onChange={(e) =>
                          void run("consent", {
                            purpose,
                            granted: e.target.checked,
                          })
                        }
                      />
                      {label}
                    </label>
                  ))}
                  <p>
                    Revocar el consentimiento no retira automáticamente
                    postulaciones previas. Puedes retirarlas en Mis
                    postulaciones y solicitar la supresión de tus datos.
                  </p>
                </section>
                <section className={styles.card}>
                  <h3>Accede y ejerce tus derechos</h3>
                  <a href={`${endpoint}?export=1`}>
                    Exportar mis datos del portal (JSON)
                  </a>
                  <p>
                    Los archivos se descargan individualmente en Documentos. El
                    historial interno del reclutador no forma parte de este
                    portal.
                  </p>
                  <form onSubmit={(e) => void submit(e, "privacy")}>
                    <label>
                      Solicitud
                      <select name="kind">
                        <option value="access">Acceso a datos</option>
                        <option value="rectification">Rectificación</option>
                        <option value="erasure">Supresión de datos</option>
                      </select>
                    </label>
                    <button disabled={busy}>
                      Registrar solicitud de privacidad
                    </button>
                  </form>
                  <p>
                    Se registra para revisión humana; no borra inmediatamente tu
                    cuenta ni registros sujetos a conservación legal.
                  </p>
                  {data.privacyRequests.map((r) => (
                    <p key={r.id}>
                      {PRIVACY_KINDS[r.kind] ?? "Solicitud"} ·{" "}
                      {PRIVACY_STATUS[r.status] ?? "Pendiente"} ·{" "}
                      {date(r.created_at)}
                    </p>
                  ))}
                  <details>
                    <summary>Historial de autorizaciones</summary>
                    {data.preferences.map((p, i) => (
                      <p key={`${p.scope}-${p.recorded_at}-${i}`}>
                        {p.scope} · {p.granted ? "Autorizado" : "Revocado"} ·{" "}
                        {date(p.recorded_at)}
                      </p>
                    ))}
                  </details>
                  <a href="/privacy">Aviso de privacidad</a>
                </section>
              </div>
            )}
          </div>
        </>
      )}
    </main>
  );
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className={styles.card}>{children}</p>;
}
function ProfileForm({
  profile,
  busy,
  save,
}: {
  profile: NonNullable<PortalData["profile"]>;
  busy: boolean;
  save: (value: Record<string, unknown>) => Promise<unknown>;
}) {
  const [experience, setExperience] = useState<Experience[]>(
    profile.experience,
  );
  return (
    <form
      className={styles.card}
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        void save({
          full_name: f.get("full_name"),
          headline: f.get("headline"),
          skills: String(f.get("skills"))
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          experience,
        });
      }}
    >
      <h3>Tu perfil profesional</h3>
      <label>
        Nombre
        <input
          name="full_name"
          defaultValue={profile.full_name}
          required
          maxLength={160}
        />
      </label>
      <label>
        Titular profesional
        <input
          name="headline"
          defaultValue={profile.headline}
          maxLength={200}
          placeholder="Qué haces y qué quieres aportar"
        />
      </label>
      <label>
        Habilidades, separadas por comas
        <textarea
          name="skills"
          defaultValue={profile.skills.join(", ")}
          maxLength={4800}
        />
      </label>
      <h4>Experiencia profesional</h4>
      {experience.map((item, index) => (
        <fieldset key={index}>
          <legend>Experiencia {index + 1}</legend>
          {(
            [
              ["role", "Puesto", 120],
              ["company", "Empresa", 120],
              ["period", "Periodo", 100],
              ["summary", "Logros y evidencias", 800],
            ] as const
          ).map(([key, label, max]) => (
            <label key={key}>
              {label}
              <input
                value={item[key]}
                maxLength={max}
                required={key === "role" || key === "company"}
                onChange={(e) =>
                  setExperience((current) =>
                    current.map((row, i) =>
                      i === index ? { ...row, [key]: e.target.value } : row,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() =>
              setExperience((current) => current.filter((_, i) => i !== index))
            }
          >
            Quitar experiencia
          </button>
        </fieldset>
      ))}
      <div className={styles.actions}>
        <button
          type="button"
          disabled={experience.length >= 30}
          onClick={() =>
            setExperience((current) => [
              ...current,
              { role: "", company: "", period: "", summary: "" },
            ])
          }
        >
          Añadir experiencia
        </button>
        <button disabled={busy}>Guardar perfil</button>
      </div>
      <p>
        Las habilidades son autodeclaradas. Tus evidencias permanecen en
        Documentos.
      </p>
    </form>
  );
}
