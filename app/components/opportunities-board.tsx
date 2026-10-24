"use client";
import OpportunityDiscovery from "./opportunity-discovery";
import { useEffect, useMemo, useState } from "react";
import { DATA_SOURCES, MODALITIES, SOURCES, appliedPace, followupMessage, funnel, isNewVacancy, needsMove, stagesOf, type RecordKind } from "../../lib/opportunities";
import { grossToNet, monthlyTakeHome, netToGross, type PayScheme } from "../../lib/opportunities-tax";

type Rec = { id: string; kind: RecordKind; data: Record<string, any>; created_at: string; updated_at: string };
type Profile = { targets?: string[]; categories?: string[]; stages?: string[]; city?: string; modality?: string; floor?: number; goal?: number; language?: "es" | "en"; dailyGoal?: number; weeklyGoal?: number; remindDays?: number };
type Undo = { label: string; run: () => Promise<void> };

const TABS = [["perfil", "Perfil"], ["vacantes", "Vacantes"], ["seguimiento", "Seguimiento"], ["resultados", "Resultados"], ["procesos", "Procesos"], ["ofertas", "Ofertas"], ["impuestos", "Impuestos"]] as const;
type Tab = typeof TABS[number][0];
const today = () => new Date().toISOString().slice(0, 10);
const money = (n: number) => n.toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 0 });
const SCHEME_LABEL: Record<PayScheme, string> = { nomina: "Nómina", honorarios: "Honorarios", resico: "RESICO" };

async function api(body?: object) {
  const res = await fetch("/api/opportunities", { ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" as const }), signal: AbortSignal.timeout(20000) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "No se pudo completar");
  return json;
}

export default function OpportunitiesBoard({ taxYear, taxNotes }: { taxYear: number; taxNotes: string[] }) {
  const [tab, setTab] = useState<Tab>("vacantes");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [records, setRecords] = useState<Rec[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [notice, setNotice] = useState("");
  const [undo, setUndo] = useState<Undo | null>(null);

  useEffect(() => { let active=true; api().then(j => { if(!active)return; setProfile(j.profile); setRecords(j.records); setState("ready"); }).catch(() => {if(active)setState("error");}); return ()=>{active=false;}; }, []);

  const stages = stagesOf(profile);
  const remindDays = profile?.remindDays ?? 5;
  const language = profile?.language ?? "es";
  const byKind = (k: RecordKind) => records.filter(r => r.kind === k);

  async function create(kind: RecordKind, data: Record<string, unknown>) {
    const { record } = await api({ action: "create", kind, data }); setRecords(r => [record, ...r]);
    setUndo({ label: "Se agregó el registro", run: async () => { await api({ action: "remove", id: record.id }); setRecords(r => r.filter(x => x.id !== record.id)); } });
    return record as Rec;
  }
  async function update(rec: Rec, patch: Record<string, unknown>, label = "Cambio guardado") {
    const before = rec.data; const next = Object.fromEntries(Object.entries({ ...rec.data, ...patch }).filter(([, v]) => v !== undefined && v !== ""));
    const { record } = await api({ action: "update", id: rec.id, data: next }); setRecords(r => r.map(x => x.id === rec.id ? record : x));
    setUndo({ label, run: async () => { const { record: back } = await api({ action: "update", id: rec.id, data: before }); setRecords(r => r.map(x => x.id === rec.id ? back : x)); } });
  }
  async function remove(rec: Rec) {
    await api({ action: "remove", id: rec.id }); setRecords(r => r.filter(x => x.id !== rec.id));
    setUndo({ label: "Registro eliminado", run: async () => { const { record } = await api({ action: "create", kind: rec.kind, data: rec.data }); setRecords(r => [record, ...r]); } });
  }
  const act = (fn: () => Promise<unknown>) => () => { setNotice(""); fn().catch(e => setNotice(e.message)); };

  if (state === "loading") return <p role="status">Cargando tu búsqueda…</p>;
  if (state === "error") return <section className="card"><p role="alert">La consulta tardó demasiado o no pudimos cargar tu información.</p><button className="btn" type="button" onClick={()=>{setState("loading");api().then(j=>{setProfile(j.profile);setRecords(j.records);setState("ready");}).catch(()=>setState("error"));}}>Reintentar</button></section>;

  return <div className="opp-board">
    <nav className="opp-tabs" role="tablist" aria-label="Secciones de Mis oportunidades">
      {TABS.map(([k, label]) => <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</button>)}
      <a className="opp-csv" href="/api/opportunities?format=csv">Descargar respaldo CSV</a>
    </nav>
    <div aria-live="polite" className="opp-status">
      {notice && <p role="alert">{notice}</p>}
      {undo && <p className="opp-undo">{undo.label}. <button type="button" onClick={act(async () => { const u = undo; setUndo(null); await u.run(); })}>Deshacer</button></p>}
    </div>
    {tab === "perfil" && <ProfileView profile={profile} save={async p => { const j = await api({ action: "saveProfile", data: p }); setProfile(j.profile); setNotice("Perfil guardado."); }} />}
    {tab === "vacantes" && <><OpportunityDiscovery targets={profile?.targets} savedUrls={byKind("vacancy").map(r => String(r.data.url ?? ""))} onImported={items => setRecords(previous => [...items.filter(item => !previous.some(r => r.id === item.id)), ...previous])}/><Vacancies records={byKind("vacancy")} profile={profile} stages={stages} create={create} update={update} remove={remove} act={act} /></>}
    {tab === "seguimiento" && <Followups records={byKind("followup")} vacancies={byKind("vacancy")} stages={stages} remindDays={remindDays} language={language} create={create} update={update} remove={remove} act={act} />}
    {tab === "resultados" && <Results records={records} stages={stages} profile={profile} />}
    {tab === "procesos" && <Processes records={byKind("vacancy").filter(v => v.data.status === "applied")} stages={stages} update={update} act={act} />}
    {tab === "ofertas" && <Offers records={byKind("offer")} create={create} update={update} remove={remove} act={act} />}
    {tab === "impuestos" && <Taxes profile={profile} year={taxYear} notes={taxNotes} />}
  </div>;
}

type Ops = { create: (k: RecordKind, d: Record<string, unknown>) => Promise<Rec>; update: (r: Rec, p: Record<string, unknown>, l?: string) => Promise<void>; remove: (r: Rec) => Promise<void>; act: (fn: () => Promise<unknown>) => () => void };

function formData(form: HTMLFormElement) {
  const out: Record<string, unknown> = {};
  for (const el of Array.from(form.elements) as HTMLInputElement[]) {
    if (!el.name) continue;
    if (el.type === "checkbox") out[el.name] = el.checked;
    else if (el.value !== "") out[el.name] = el.type === "number" ? Number(el.value) : el.value;
  }
  return out;
}
const list = (s: FormDataEntryValue | null) => String(s ?? "").split(",").map(x => x.trim()).filter(Boolean);

function ProfileView({ profile, save }: { profile: Profile | null; save: (p: Profile) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return <form className="card opp-form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true);
    save({ targets: list(f.get("targets")).slice(0, 10), categories: list(f.get("categories")), stages: list(f.get("stages")), city: String(f.get("city") ?? ""), modality: String(f.get("modality") || "") || undefined,
      floor: Number(f.get("floor")) || undefined, goal: Number(f.get("goal")) || undefined, language: f.get("language") === "en" ? "en" : "es", dailyGoal: Number(f.get("dailyGoal")) || 5, weeklyGoal: Number(f.get("weeklyGoal")) || 25, remindDays: Number(f.get("remindDays")) || 5 } as Profile)
      .finally(() => setBusy(false)); }}>
    <h2>Tu perfil de búsqueda</h2>
    <p className="muted">Con esto se ordenan tus vacantes, se calculan tus metas y se arman los mensajes. Puedes cambiarlo cuando quieras.</p>
    <label>Puestos que buscas (hasta 10, separados por coma)<input name="targets" defaultValue={profile?.targets?.join(", ")} placeholder="Customer Success, Soporte, Onboarding" /></label>
    <label>Categorías para agrupar vacantes (separadas por coma)<input name="categories" defaultValue={profile?.categories?.join(", ")} placeholder="Si lo dejas vacío, se agrupan por puesto" /></label>
    <label>Etapas de tus procesos (separadas por coma, en orden)<input name="stages" defaultValue={stagesOf(profile).join(", ")} /></label>
    <div className="opp-grid">
      <label>Ciudad o «remoto»<input name="city" defaultValue={profile?.city} /></label>
      <label>Modalidad preferida<select name="modality" defaultValue={profile?.modality ?? ""}><option value="">Sin preferencia</option>{MODALITIES.map(m => <option key={m} value={m}>{m === "hibrido" ? "Híbrido" : m[0].toUpperCase() + m.slice(1)}</option>)}</select></label>
      <label>Sueldo piso mensual (bruto)<input name="floor" type="number" min={0} defaultValue={profile?.floor} /></label>
      <label>Sueldo objetivo mensual (bruto)<input name="goal" type="number" min={0} defaultValue={profile?.goal} /></label>
      <label>Idioma de los mensajes<select name="language" defaultValue={profile?.language ?? "es"}><option value="es">Español</option><option value="en">Inglés</option></select></label>
      <label>Meta diaria de postulaciones<input name="dailyGoal" type="number" min={0} max={100} defaultValue={profile?.dailyGoal ?? 5} /></label>
      <label>Meta semanal<input name="weeklyGoal" type="number" min={0} max={500} defaultValue={profile?.weeklyGoal ?? 25} /></label>
      <label>Recordar seguimiento después de (días)<input name="remindDays" type="number" min={1} max={60} defaultValue={profile?.remindDays ?? 5} /></label>
    </div>
    <button className="btn" disabled={busy}>{busy ? "Guardando…" : "Guardar perfil"}</button>
  </form>;
}

function Vacancies({ records, profile, stages, create, update, remove, act }: { records: Rec[]; profile: Profile | null; stages: string[] } & Ops) {
  const [view, setView] = useState<"pending" | "applied" | "discarded">("pending");
  const [adding, setAdding] = useState(false);
  const shown = records.filter(r => (r.data.status ?? "pending") === view).sort((a, b) => Number(!!b.data.starred) - Number(!!a.data.starred) || String(b.data.publishedOn ?? "").localeCompare(String(a.data.publishedOn ?? "")));
  const groups = useMemo(() => { const m = new Map<string, Rec[]>(); for (const r of shown) { const k = r.data.category || "Sin categoría"; m.set(k, [...(m.get(k) ?? []), r]); } return [...m.entries()]; }, [shown]);
  const q = encodeURIComponent((profile?.targets ?? []).slice(0, 3).join(" OR ") || "empleo"); const loc = encodeURIComponent(profile?.city ?? "");
  const boards = [["Indeed", `https://mx.indeed.com/jobs?q=${q}&l=${loc}&fromage=15`], ["LinkedIn", `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}&f_TPR=r1296000`], ["OCC", `https://www.occ.com.mx/empleos/de-${q}/`], ["Glassdoor", `https://www.glassdoor.com.mx/Empleo/empleos.htm?sc.keyword=${q}`]];
  const count = (s: string) => records.filter(r => (r.data.status ?? "pending") === s).length;
  return <section className="opp-section">
    <div className="opp-toolbar">
      <div className="opp-segment" role="group" aria-label="Filtrar vacantes">
        {([["pending", "Por postular"], ["applied", "Postuladas"], ["discarded", "Descartadas"]] as const).map(([k, l]) => <button key={k} type="button" aria-pressed={view === k} onClick={() => setView(k)}>{l} ({count(k)})</button>)}
      </div>
      <button type="button" className="btn" onClick={() => setAdding(a => !a)}>{adding ? "Cerrar" : "Agregar vacante"}</button>
    </div>
    <details className="opp-boards"><summary>Buscar en bolsas de empleo</summary><p className="muted">Abre búsquedas con tus puestos y ciudad, de los últimos 15 días. Copia aquí las que te interesen.</p><div className="opp-links">{boards.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer">{n} ↗</a>)}</div></details>
    {adding && <form className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; act(async () => { await create("vacancy", { ...formData(form), status: "pending" }); form.reset(); setAdding(false); })(); }}>
      <div className="opp-grid">
        <label>Empresa<input name="company" required maxLength={120} /></label><label>Puesto<input name="title" required maxLength={160} /></label>
        <label>Categoría<input name="category" list="opp-categories" maxLength={80} /></label><label>Ubicación<input name="location" maxLength={120} /></label>
        <label>Fuente<select name="source" defaultValue="Indeed">{SOURCES.map(s => <option key={s}>{s}</option>)}</select></label><label>Enlace<input name="url" type="url" maxLength={500} /></label>
        <label>Fecha de publicación<input name="publishedOn" type="date" max={today()} /></label><label>Salario (si lo dice)<input name="salary" maxLength={120} /></label>
      </div>
      <datalist id="opp-categories">{(profile?.categories?.length ? profile.categories : profile?.targets ?? []).map(c => <option key={c} value={c} />)}</datalist>
      <label>Nota<textarea name="note" maxLength={2000} rows={2} /></label>
      <label className="opp-check"><input type="checkbox" name="starred" /> Marcar como destacada</label>
      <button className="btn">Guardar vacante</button>
    </form>}
    {groups.length === 0 && <p className="opp-empty">{view === "pending" ? "No tienes vacantes por postular. Agrega la primera o búscala en las bolsas de empleo." : "Nada por aquí todavía."}</p>}
    {groups.map(([cat, items]) => <div key={cat} className="opp-group"><h2>{cat} <span>{items.length}</span></h2><div className="opp-cards">
      {items.map(r => <article key={r.id} className="opp-card" data-starred={!!r.data.starred}>
        <header><h3>{r.data.starred && <span aria-label="Destacada">★ </span>}{r.data.title}</h3><p>{r.data.company}{r.data.location ? ` · ${r.data.location}` : ""}</p></header>
        <p className="opp-meta">{r.data.source ?? "Otro"}{r.data.publishedOn ? ` · publicada ${r.data.publishedOn}` : ""}{isNewVacancy(r.data.publishedOn) && view === "pending" ? <span className="opp-badge">Nueva</span> : null}{r.data.salary ? ` · ${r.data.salary}` : ""}</p>
        {r.data.note && <p className="opp-note">{r.data.note}</p>}
        {r.data.appliedOn && <p className="opp-meta">Postulaste el {r.data.appliedOn} · {r.data.stage ?? stages[0]}</p>}
        <div className="opp-actions">
          {r.data.url && view === "pending" && <a className="btn secondary" href={r.data.url} target="_blank" rel="noopener noreferrer">Ir a postular ↗</a>}
          {view === "pending" && <button type="button" className="btn" onClick={act(() => update(r, { status: "applied", appliedOn: today(), stage: stages[0] }, "Marcada como postulada"))}>Ya apliqué</button>}
          {view === "pending" && <button type="button" className="btn secondary" onClick={act(() => update(r, { status: "discarded" }, "Vacante descartada"))}>Descartar</button>}
          {view !== "pending" && <button type="button" className="btn secondary" onClick={act(() => update(r, { status: "pending", appliedOn: undefined, stage: undefined }, "Regresó a por postular"))}>Regresar a por postular</button>}
          <button type="button" className="btn secondary" onClick={act(() => update(r, { starred: !r.data.starred }))}>{r.data.starred ? "Quitar estrella" : "Destacar"}</button>
          <button type="button" className="opp-link" onClick={act(() => remove(r))}>Eliminar</button>
        </div>
      </article>)}
    </div></div>)}
  </section>;
}

function Followups({ records, vacancies, stages, remindDays, language, create, update, remove, act }: { records: Rec[]; vacancies: Rec[]; stages: string[]; remindDays: number; language: "es" | "en" } & Ops) {
  const [adding, setAdding] = useState(false); const [copied, setCopied] = useState("");
  const open = records.filter(r => !r.data.closed);
  const pending = open.filter(r => needsMove(r.data, remindDays)).length;
  const applied = vacancies.filter(v => v.data.status === "applied");
  return <section className="opp-section">
    <div className="opp-toolbar"><p className="opp-lead">{pending === 0 ? "Ningún proceso espera que te muevas hoy." : `${pending} ${pending === 1 ? "proceso necesita" : "procesos necesitan"} que te muevas.`}</p><button type="button" className="btn" onClick={() => setAdding(a => !a)}>{adding ? "Cerrar" : "Agregar proceso"}</button></div>
    {adding && <form className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const d = formData(form); const v = applied.find(x => x.id === d.vacancyId);
      act(async () => { await create("followup", { ...d, company: d.company || v?.data.company, title: d.title || v?.data.title, lastContact: d.lastContact || today() }); form.reset(); setAdding(false); })(); }}>
      {applied.length > 0 && <label>Vacante (opcional)<select name="vacancyId" defaultValue=""><option value="">Sin vincular</option>{applied.map(v => <option key={v.id} value={v.id}>{v.data.company} · {v.data.title}</option>)}</select></label>}
      <div className="opp-grid">
        <label>Empresa<input name="company" maxLength={120} /></label><label>Puesto<input name="title" maxLength={160} /></label>
        <label>Contacto<input name="contact" maxLength={160} /></label><label>Próximo paso<input name="nextStep" maxLength={300} /></label>
        <label>¿De quién es el turno?<select name="turn" defaultValue="ellos"><option value="ellos">De ellos</option><option value="yo">Mío</option></select></label>
        <label>Fecha del próximo paso<input name="nextDate" type="date" /></label><label>Último contacto<input name="lastContact" type="date" max={today()} /></label>
        <label>Etapa<select name="stage" defaultValue={stages[0]}>{stages.map(s => <option key={s}>{s}</option>)}</select></label>
      </div>
      <button className="btn">Guardar proceso</button>
    </form>}
    {open.length === 0 && <p className="opp-empty">Aún no registras procesos. Cuando una empresa te responda, agrégalo aquí.</p>}
    <div className="opp-cards">{open.map(r => { const move = needsMove(r.data, remindDays); return <article key={r.id} className="opp-card" data-move={move}>
      <header><h3>{r.data.company}</h3><p>{r.data.title}{r.data.contact ? ` · ${r.data.contact}` : ""}</p></header>
      <p className="opp-meta">{r.data.stage ?? stages[0]} · turno de {r.data.turn === "yo" ? "ti" : "ellos"}{r.data.lastContact ? ` · último contacto ${r.data.lastContact}` : ""}</p>
      {r.data.nextStep && <p>Próximo paso: {r.data.nextStep}{r.data.nextDate ? ` (${r.data.nextDate})` : ""}</p>}
      {move && <p className="opp-badge warn">{r.data.turn === "yo" ? "Te toca a ti" : `Sin respuesta en ${remindDays}+ días: envía un seguimiento`}</p>}
      <div className="opp-actions">
        <button type="button" className="btn secondary" onClick={() => { navigator.clipboard?.writeText(followupMessage(r.data, language)).then(() => setCopied(r.id)).catch(() => setCopied("")); }}>{copied === r.id ? "Mensaje copiado" : "Copiar mensaje de seguimiento"}</button>
        <button type="button" className="btn secondary" onClick={act(() => update(r, { turn: r.data.turn === "yo" ? "ellos" : "yo", lastContact: today() }, "Turno actualizado"))}>{r.data.turn === "yo" ? "Ya respondí" : "Me respondieron"}</button>
        <select aria-label="Cambiar etapa" value={r.data.stage ?? stages[0]} onChange={e => act(() => update(r, { stage: e.target.value }, "Etapa actualizada"))()}>{stages.map(s => <option key={s}>{s}</option>)}</select>
        <button type="button" className="btn secondary" onClick={act(() => update(r, { closed: true }, "Proceso cerrado"))}>Cerrar proceso</button>
        <button type="button" className="opp-link" onClick={act(() => remove(r))}>Eliminar</button>
      </div>
    </article>; })}</div>
  </section>;
}

function Results({ records, stages, profile }: { records: Rec[]; stages: string[]; profile: Profile | null }) {
  const f = funnel(records, stages); const pace = appliedPace(records);
  const daily = profile?.dailyGoal ?? 5, weekly = profile?.weeklyGoal ?? daily * 5; const top = f.steps[0]?.count || 0;
  return <section className="opp-section opp-results">
    <div className="gx-kpis">
      <article className="gx-kpi"><div><h2>Hoy</h2><strong>{pace.today}/{daily}</strong><progress max={daily || 1} value={Math.min(pace.today, daily)} aria-label="Meta diaria" /><p>postulaciones de tu meta diaria</p></div></article>
      <article className="gx-kpi"><div><h2>Últimos 7 días</h2><strong>{pace.week}/{weekly}</strong><progress max={weekly || 1} value={Math.min(pace.week, weekly)} aria-label="Meta semanal" /><p>de tu meta semanal</p></div></article>
      <article className="gx-kpi"><div><h2>Respuesta promedio</h2><strong>{f.avgResponseDays === null ? "—" : `${f.avgResponseDays} d`}</strong><p>desde que postulas</p></div></article>
      <article className="gx-kpi"><div><h2>Tasa de respuesta</h2><strong>{top ? `${Math.round(((f.steps[1]?.count ?? 0) / top) * 100)}%` : "—"}</strong><p>de tus postulaciones</p></div></article>
    </div>
    <div className="card"><h2>Embudo</h2><ol className="opp-funnel">{f.steps.map(s => <li key={s.stage}><span>{s.stage}</span><i style={{ width: `${top ? Math.max(4, (s.count / top) * 100) : 4}%` }} /><b>{s.count}</b></li>)}</ol>
      <p className="muted">Se cuenta cada vacante postulada según la etapa a la que llegó. Cambia la etapa en «Procesos».</p></div>
    <div className="card"><h2>¿Qué versión de CV responde mejor?</h2>{f.cv.length === 0 ? <p className="muted">Anota la versión de CV al postular para comparar.</p> :
      <table className="opp-table"><thead><tr><th>Versión</th><th>Enviadas</th><th>Con respuesta</th><th>Tasa</th></tr></thead><tbody>{f.cv.map(c => <tr key={c.version}><td>{c.version}</td><td>{c.sent}</td><td>{c.answered}</td><td>{c.rate}%</td></tr>)}</tbody></table>}</div>
  </section>;
}

function Processes({ records, stages, update, act }: { records: Rec[]; stages: string[] } & Pick<Ops, "update" | "act">) {
  if (records.length === 0) return <p className="opp-empty">Cuando marques una vacante como «Ya apliqué», aparecerá aquí.</p>;
  return <section className="opp-section"><div className="opp-pipeline">{stages.map(stage => { const items = records.filter(r => (r.data.stage ?? stages[0]) === stage); return <div key={stage} className="opp-column"><h2>{stage} <span>{items.length}</span></h2>
    {items.map(r => { const at = stages.indexOf(stage); return <article key={r.id} className="opp-chip"><strong>{r.data.company}</strong><span>{r.data.title}</span>
      <div className="opp-actions">{at > 0 && <button type="button" className="opp-link" onClick={act(() => update(r, { stage: stages[at - 1] }, "Etapa actualizada"))}>← Atrás</button>}
        {at < stages.length - 1 && <button type="button" className="opp-link" onClick={act(() => update(r, { stage: stages[at + 1], respondedOn: r.data.respondedOn ?? (at === 0 ? today() : undefined) }, "Etapa actualizada"))}>Avanzar →</button>}</div></article>; })}
  </div>; })}</div></section>;
}

const OFFER_FIELDS: [string, string, "number" | "text"][] = [["officeDays", "Días de oficina por semana", "number"], ["commuteCost", "Costo de traslado por día", "number"], ["commuteMinutes", "Minutos de traslado por día", "number"], ["vouchers", "Vales al mes", "number"], ["savingsFund", "Fondo de ahorro al mes (tu parte que recibes)", "number"], ["aguinaldoDays", "Días de aguinaldo", "number"], ["vacationDays", "Días de vacaciones", "number"], ["vacationPremium", "Prima vacacional %", "number"], ["variable", "Variable o bono mensual promedio", "number"], ["other", "Otras prestaciones", "text"]];

function Offers({ records, create, update, remove, act }: { records: Rec[] } & Ops) {
  const [editing, setEditing] = useState<Rec | "new" | null>(null);
  const best = Math.max(0, ...records.map(r => monthlyTakeHome(r.data).total));
  return <section className="opp-section">
    <div className="opp-toolbar"><p className="opp-lead">Compara ofertas por lo que te queda al mes, no solo por el sueldo.</p><button type="button" className="btn" onClick={() => setEditing(editing ? null : "new")}>{editing ? "Cerrar" : "Agregar oferta"}</button></div>
    {editing && <form key={editing === "new" ? "new" : editing.id} className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const d = formData(form);
      act(async () => { if (editing === "new") await create("offer", d); else await update(editing, d, "Oferta actualizada"); setEditing(null); })(); }}>
      <div className="opp-grid">
        <label>Empresa<input name="company" required defaultValue={editing !== "new" ? editing.data.company : ""} /></label><label>Puesto<input name="title" defaultValue={editing !== "new" ? editing.data.title : ""} /></label>
        <label>Monto mensual<input name="amount" type="number" min={0} required defaultValue={editing !== "new" ? editing.data.amount : ""} /></label>
        <label>El monto es<select name="amountKind" defaultValue={editing !== "new" ? editing.data.amountKind ?? "bruto" : "bruto"}><option value="bruto">Bruto (antes de impuestos)</option><option value="neto">Neto (lo que recibes)</option></select></label>
        <label>Forma de pago<select name="payScheme" defaultValue={editing !== "new" ? editing.data.payScheme ?? "nomina" : "nomina"}>{(["nomina", "honorarios", "resico"] as PayScheme[]).map(s => <option key={s} value={s}>{SCHEME_LABEL[s]}</option>)}</select></label>
        <label>Modalidad<select name="modality" defaultValue={editing !== "new" ? editing.data.modality ?? "" : ""}><option value="">Sin dato</option>{MODALITIES.map(m => <option key={m} value={m}>{m === "hibrido" ? "Híbrido" : m[0].toUpperCase() + m.slice(1)}</option>)}</select></label>
        {OFFER_FIELDS.map(([k, l, t]) => <label key={k}>{l}<input name={k} type={t} min={t === "number" ? 0 : undefined} defaultValue={editing !== "new" ? editing.data[k] ?? "" : ""} /></label>)}
        <label>¿De dónde sale el dato?<select name="source" defaultValue={editing !== "new" ? editing.data.source ?? "entrevista" : "entrevista"}>{DATA_SOURCES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></label>
      </div>
      <label className="opp-check"><input type="checkbox" name="sgmm" defaultChecked={editing !== "new" && !!editing.data.sgmm} /> Incluye seguro de gastos médicos mayores</label>
      <label>Nota<textarea name="note" rows={2} defaultValue={editing !== "new" ? editing.data.note ?? "" : ""} /></label>
      <button className="btn">Guardar oferta</button>
    </form>}
    {records.length === 0 && !editing && <p className="opp-empty">Cuando recibas una oferta, agrégala para ver cuánto te queda al mes.</p>}
    <div className="opp-offers">{records.map(r => { const t = monthlyTakeHome(r.data); return <article key={r.id} className="opp-card" data-best={records.length > 1 && t.total === best}>
      <header><h3>{r.data.company}</h3><p>{r.data.title}</p></header>
      <p className="opp-take">¿Cuánto te queda al mes? <strong>{money(t.total)}</strong></p>
      <dl className="opp-dl">
        <dt>Monto</dt><dd>{money(r.data.amount ?? 0)} {r.data.amountKind ?? "bruto"} · {SCHEME_LABEL[(r.data.payScheme ?? "nomina") as PayScheme]}</dd>
        <dt>Neto estimado</dt><dd>{money(t.net)}</dd>
        {t.aguinaldo > 0 && <><dt>Aguinaldo y prima (al mes)</dt><dd>{money(t.aguinaldo + t.premium)}</dd></>}
        {(r.data.vouchers || r.data.savingsFund) && <><dt>Vales y fondo</dt><dd>{money((r.data.vouchers ?? 0) + (r.data.savingsFund ?? 0))}</dd></>}
        {t.commute > 0 && <><dt>Traslado</dt><dd>−{money(t.commute)}{r.data.commuteMinutes ? ` · ${Math.round((r.data.commuteMinutes * (r.data.officeDays ?? 0) * 4.33) / 60)} h al mes` : ""}</dd></>}
        <dt>Modalidad</dt><dd>{r.data.modality ?? "Sin dato"}{r.data.sgmm ? " · con SGMM" : ""}</dd>
        <dt>Fuente</dt><dd>{r.data.source ?? "Sin fuente"}</dd>
      </dl>
      {t.assumptions.length > 0 && <ul className="opp-assume">{t.assumptions.map(a => <li key={a}>{a}</li>)}</ul>}
      <div className="opp-actions"><button type="button" className="btn secondary" onClick={() => setEditing(r)}>Editar</button><button type="button" className="opp-link" onClick={act(() => remove(r))}>Eliminar</button></div>
    </article>; })}</div>
  </section>;
}

function Taxes({ profile, year, notes }: { profile: Profile | null; year: number; notes: string[] }) {
  const [amount, setAmount] = useState(profile?.goal ?? 30000); const [mode, setMode] = useState<"gross" | "net">("gross"); const [deductions, setDeductions] = useState(0);
  const rows = (["nomina", "honorarios", "resico"] as PayScheme[]).map(s => { const gross = mode === "gross" ? amount : netToGross(amount, s, { deductions }); return grossToNet(gross, s, { deductions }); });
  return <section className="opp-section">
    <div className="card opp-form">
      <h2>Simulador de bruto a neto · {year}</h2>
      <p className="opp-warning" role="note">Es una estimación para comparar opciones, no un cálculo fiscal. Confírmalo con tu contador o en el portal del SAT.</p>
      <div className="opp-grid">
        <label>Monto mensual<input type="number" min={0} value={amount} onChange={e => setAmount(Math.max(0, Number(e.target.value) || 0))} /></label>
        <label>Ese monto es<select value={mode} onChange={e => setMode(e.target.value as "gross" | "net")}><option value="gross">Bruto: quiero saber mi neto</option><option value="net">Neto: quiero saber qué bruto pedir</option></select></label>
        <label>Gastos deducibles al mes (honorarios)<input type="number" min={0} value={deductions} onChange={e => setDeductions(Math.max(0, Number(e.target.value) || 0))} /></label>
      </div>
    </div>
    <div className="opp-offers">{rows.map(r => <article key={r.scheme} className="opp-card">
      <header><h3>{SCHEME_LABEL[r.scheme]}</h3></header>
      <p className="opp-take">Neto al mes <strong>{money(r.net)}</strong></p>
      <dl className="opp-dl"><dt>Bruto</dt><dd>{money(r.gross)}</dd><dt>ISR</dt><dd>{money(r.isr)}</dd>
        {r.subsidy > 0 && <><dt>Subsidio al empleo</dt><dd>+{money(r.subsidy)}</dd></>}{r.imss > 0 && <><dt>IMSS (tu parte)</dt><dd>{money(r.imss)}</dd></>}
        {r.ivaCharged > 0 && <><dt>IVA que cobras</dt><dd>{money(r.ivaCharged)} (se entera al SAT)</dd></>}{r.isrWithheld > 0 && <><dt>ISR que te retienen</dt><dd>{money(r.isrWithheld)}</dd></>}</dl>
      {profile?.floor ? <p className={r.net >= profile.floor * 0.75 ? "opp-meta" : "opp-badge warn"}>Tu piso es {money(profile.floor)} bruto</p> : null}
      {r.warning && <p className="opp-badge warn">{r.warning}</p>}
      {r.scheme !== "nomina" && <p className="opp-meta">Como independiente pagas tu seguridad social por tu cuenta (por ejemplo, incorporación voluntaria al IMSS) y presentas declaraciones mensuales.</p>}
    </article>)}</div>
    <details className="card"><summary>Qué parámetros usa esta estimación</summary><ul>{notes.map(n => <li key={n}>{n}</li>)}</ul></details>
  </section>;
}
