"use client";
import LocalizedClient from "./localization/client";
import OpportunityDiscovery from "./opportunity-discovery";
import { useEffect, useMemo, useState } from "react";
import { DATA_SOURCES, MODALITIES, SOURCES, appliedPace, followupMessage, funnel, isNewVacancy, needsMove, stagesOf, type RecordKind } from "../../lib/opportunities";
import { grossToNet, monthlyTakeHome, netToGross, type PayScheme } from "../../lib/opportunities-tax";
import { Button, Checkbox, DatePicker, Select, TextArea, TextField } from "../ui";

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

  if (state === "loading") return <LocalizedClient><p role="status">Cargando tu búsqueda…</p></LocalizedClient>;
  if (state === "error") return <LocalizedClient><section className="card"><p role="alert">La consulta tardó demasiado o no pudimos cargar tu información.</p><Button onClick={()=>{setState("loading");api().then(j=>{setProfile(j.profile);setRecords(j.records);setState("ready");}).catch(()=>setState("error"));}}>Reintentar</Button></section></LocalizedClient>;

  return <LocalizedClient><div className="opp-board">
    <nav className="opp-tabs" role="tablist" aria-label="Secciones de Mis oportunidades">
      {TABS.map(([k, label]) => <Button variant="secondary" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{label}</Button>)}
      <a className="opp-csv" href="/api/opportunities?format=csv">Descargar respaldo CSV</a>
    </nav>
    <div aria-live="polite" className="opp-status">
      {notice && <p role="alert">{notice}</p>}
      {undo && <p className="opp-undo">{undo.label}. <Button variant="secondary" onClick={act(async () => { const u = undo; setUndo(null); await u.run(); })}>Deshacer</Button></p>}
    </div>
    {tab === "perfil" && <ProfileView profile={profile} save={async p => { const j = await api({ action: "saveProfile", data: p }); setProfile(j.profile); setNotice("Perfil guardado."); }} />}
    {tab === "vacantes" && <><OpportunityDiscovery targets={profile?.targets} savedUrls={byKind("vacancy").map(r => String(r.data.url ?? ""))} onImported={items => setRecords(previous => [...items.filter(item => !previous.some(r => r.id === item.id)), ...previous])}/><Vacancies records={byKind("vacancy")} profile={profile} stages={stages} create={create} update={update} remove={remove} act={act} /></>}
    {tab === "seguimiento" && <Followups records={byKind("followup")} vacancies={byKind("vacancy")} stages={stages} remindDays={remindDays} language={language} create={create} update={update} remove={remove} act={act} />}
    {tab === "resultados" && <Results records={records} stages={stages} profile={profile} />}
    {tab === "procesos" && <Processes records={byKind("vacancy").filter(v => v.data.status === "applied")} stages={stages} update={update} act={act} />}
    {tab === "ofertas" && <Offers records={byKind("offer")} create={create} update={update} remove={remove} act={act} />}
    {tab === "impuestos" && <Taxes profile={profile} year={taxYear} notes={taxNotes} />}
  </div></LocalizedClient>;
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
  return <LocalizedClient><form className="card opp-form" onSubmit={e => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true);
    save({ targets: list(f.get("targets")).slice(0, 10), categories: list(f.get("categories")), stages: list(f.get("stages")), city: String(f.get("city") ?? ""), modality: String(f.get("modality") || "") || undefined,
      floor: Number(f.get("floor")) || undefined, goal: Number(f.get("goal")) || undefined, language: f.get("language") === "en" ? "en" : "es", dailyGoal: Number(f.get("dailyGoal")) || 5, weeklyGoal: Number(f.get("weeklyGoal")) || 25, remindDays: Number(f.get("remindDays")) || 5 } as Profile)
      .finally(() => setBusy(false)); }}>
    <h2>Tu perfil de búsqueda</h2>
    <p className="muted">Con esto se ordenan tus vacantes, se calculan tus metas y se arman los mensajes. Puedes cambiarlo cuando quieras.</p>
    <TextField label="Puestos que buscas (hasta 10, separados por coma)" name="targets" placeholder="Customer Success, Soporte, Onboarding" defaultValue={profile?.targets?.join(", ")} />
    <TextField label="Categorías para agrupar vacantes (separadas por coma)" name="categories" placeholder="Si lo dejas vacío, se agrupan por puesto" defaultValue={profile?.categories?.join(", ")} />
    <TextField label="Etapas de tus procesos (separadas por coma, en orden)" name="stages" defaultValue={stagesOf(profile).join(", ")} />
    <div className="opp-grid">
      <TextField label="Ciudad o «remoto»" name="city" defaultValue={profile?.city} />
      <Select label="Modalidad preferida" name="modality" defaultValue={profile?.modality ?? ""} options={[{ id: "", label: "Sin preferencia" }, ...MODALITIES.map((m) => ({ id: String(m), label: String(m === "hibrido" ? "Híbrido" : m[0].toUpperCase() + m.slice(1)) }))]} />
      <TextField label="Sueldo piso mensual (bruto)" name="floor" defaultValue={String(profile?.floor ?? "")} inputMode="numeric" />
      <TextField label="Sueldo objetivo mensual (bruto)" name="goal" defaultValue={String(profile?.goal ?? "")} inputMode="numeric" />
      <Select label="Idioma de los mensajes" name="language" defaultValue={profile?.language ?? "es"} options={[{ id: "es", label: "Español" }, { id: "en", label: "Inglés" }]} />
      <TextField label="Meta diaria de postulaciones" name="dailyGoal" defaultValue={String(profile?.dailyGoal ?? 5)} inputMode="numeric" />
      <TextField label="Meta semanal" name="weeklyGoal" defaultValue={String(profile?.weeklyGoal ?? 25)} inputMode="numeric" />
      <TextField label="Recordar seguimiento después de (días)" name="remindDays" defaultValue={String(profile?.remindDays ?? 5)} inputMode="numeric" />
    </div>
    <Button type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar perfil"}</Button>
  </form></LocalizedClient>;
}

function Vacancies({ records, profile, stages, create, update, remove, act }: { records: Rec[]; profile: Profile | null; stages: string[] } & Ops) {
  const [view, setView] = useState<"pending" | "applied" | "discarded">("pending");
  const [adding, setAdding] = useState(false);
  const shown = records.filter(r => (r.data.status ?? "pending") === view).sort((a, b) => Number(!!b.data.starred) - Number(!!a.data.starred) || String(b.data.publishedOn ?? "").localeCompare(String(a.data.publishedOn ?? "")));
  const groups = useMemo(() => { const m = new Map<string, Rec[]>(); for (const r of shown) { const k = r.data.category || "Sin categoría"; m.set(k, [...(m.get(k) ?? []), r]); } return [...m.entries()]; }, [shown]);
  const q = encodeURIComponent((profile?.targets ?? []).slice(0, 3).join(" OR ") || "empleo"); const loc = encodeURIComponent(profile?.city ?? "");
  const boards = [["Indeed", `https://mx.indeed.com/jobs?q=${q}&l=${loc}&fromage=15`], ["LinkedIn", `https://www.linkedin.com/jobs/search/?keywords=${q}&location=${loc}&f_TPR=r1296000`], ["OCC", `https://www.occ.com.mx/empleos/de-${q}/`], ["Glassdoor", `https://www.glassdoor.com.mx/Empleo/empleos.htm?sc.keyword=${q}`]];
  const count = (s: string) => records.filter(r => (r.data.status ?? "pending") === s).length;
  return <LocalizedClient><section className="opp-section">
    <div className="opp-toolbar">
      <div className="opp-segment" role="group" aria-label="Filtrar vacantes">
        {([["pending", "Por postular"], ["applied", "Postuladas"], ["discarded", "Descartadas"]] as const).map(([k, l]) => <Button variant="secondary" key={k} aria-pressed={view === k} onClick={() => setView(k)}>{l} ({count(k)})</Button>)}
      </div>
      <Button onClick={() => setAdding(a => !a)}>{adding ? "Cerrar" : "Agregar vacante"}</Button>
    </div>
    <details className="opp-boards"><summary>Buscar en bolsas de empleo</summary><p className="muted">Abre búsquedas con tus puestos y ciudad, de los últimos 15 días. Copia aquí las que te interesen.</p><div className="opp-links">{boards.map(([n, u]) => <a key={n} href={u} target="_blank" rel="noopener noreferrer">{n} ↗</a>)}</div></details>
    {adding && <form className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; act(async () => { await create("vacancy", { ...formData(form), status: "pending" }); form.reset(); setAdding(false); })(); }}>
      <div className="opp-grid">
        <TextField label="Empresa" name="company" maxLength={120} isRequired /><TextField label="Puesto" name="title" maxLength={160} isRequired />
        <TextField label="Categoría" name="category" maxLength={80} /><TextField label="Ubicación" name="location" maxLength={120} />
        <Select label="Fuente" name="source" defaultValue="Indeed" options={[...SOURCES.map((s) => ({ id: String(s), label: s }))]} /><TextField label="Enlace" name="url" maxLength={500} />
        <DatePicker label="Fecha de publicación" name="publishedOn" /><TextField label="Salario (si lo dice)" name="salary" maxLength={120} />
      </div>
      <datalist id="opp-categories">{(profile?.categories?.length ? profile.categories : profile?.targets ?? []).map(c => <option key={c} value={c} />)}</datalist>
      <TextArea label="Nota" name="note" maxLength={2000} rows={2} />
      <Checkbox className="opp-check" name="starred">Marcar como destacada</Checkbox>
      <Button type="submit">Guardar vacante</Button>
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
          {view === "pending" && <Button onClick={act(() => update(r, { status: "applied", appliedOn: today(), stage: stages[0] }, "Marcada como postulada"))}>Ya apliqué</Button>}
          {view === "pending" && <Button variant="secondary" onClick={act(() => update(r, { status: "discarded" }, "Vacante descartada"))}>Descartar</Button>}
          {view !== "pending" && <Button variant="secondary" onClick={act(() => update(r, { status: "pending", appliedOn: undefined, stage: undefined }, "Regresó a por postular"))}>Regresar a por postular</Button>}
          <Button variant="secondary" onClick={act(() => update(r, { starred: !r.data.starred }))}>{r.data.starred ? "Quitar estrella" : "Destacar"}</Button>
          <Button variant="danger" size="sm" onClick={act(() => remove(r))}>Eliminar</Button>
        </div>
      </article>)}
    </div></div>)}
  </section></LocalizedClient>;
}

function Followups({ records, vacancies, stages, remindDays, language, create, update, remove, act }: { records: Rec[]; vacancies: Rec[]; stages: string[]; remindDays: number; language: "es" | "en" } & Ops) {
  const [adding, setAdding] = useState(false); const [copied, setCopied] = useState("");
  const open = records.filter(r => !r.data.closed);
  const pending = open.filter(r => needsMove(r.data, remindDays)).length;
  const applied = vacancies.filter(v => v.data.status === "applied");
  return <LocalizedClient><section className="opp-section">
    <div className="opp-toolbar"><p className="opp-lead">{pending === 0 ? "Ningún proceso espera que te muevas hoy." : `${pending} ${pending === 1 ? "proceso necesita" : "procesos necesitan"} que te muevas.`}</p><Button onClick={() => setAdding(a => !a)}>{adding ? "Cerrar" : "Agregar proceso"}</Button></div>
    {adding && <form className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const d = formData(form); const v = applied.find(x => x.id === d.vacancyId);
      act(async () => { await create("followup", { ...d, company: d.company || v?.data.company, title: d.title || v?.data.title, lastContact: d.lastContact || today() }); form.reset(); setAdding(false); })(); }}>
      {applied.length > 0 && <Select label="Vacante (opcional)" name="vacancyId" defaultValue="" options={[{ id: "", label: "Sin vincular" }, ...applied.map((v) => ({ id: String(v.id), label: String(`${v.data.company} · ${v.data.title}`) }))]} />}
      <div className="opp-grid">
        <TextField label="Empresa" name="company" maxLength={120} /><TextField label="Puesto" name="title" maxLength={160} />
        <TextField label="Contacto" name="contact" maxLength={160} /><TextField label="Próximo paso" name="nextStep" maxLength={300} />
        <Select label="¿De quién es el turno?" name="turn" defaultValue="ellos" options={[{ id: "ellos", label: "De ellos" }, { id: "yo", label: "Mío" }]} />
        <DatePicker label="Fecha del próximo paso" name="nextDate" /><DatePicker label="Último contacto" name="lastContact" />
        <Select label="Etapa" name="stage" defaultValue={String(stages[0])} options={[...stages.map((s) => ({ id: String(s), label: s }))]} />
      </div>
      <Button type="submit">Guardar proceso</Button>
    </form>}
    {open.length === 0 && <p className="opp-empty">Aún no registras procesos. Cuando una empresa te responda, agrégalo aquí.</p>}
    <div className="opp-cards">{open.map(r => { const move = needsMove(r.data, remindDays); return <article key={r.id} className="opp-card" data-move={move}>
      <header><h3>{r.data.company}</h3><p>{r.data.title}{r.data.contact ? ` · ${r.data.contact}` : ""}</p></header>
      <p className="opp-meta">{r.data.stage ?? stages[0]} · turno de {r.data.turn === "yo" ? "ti" : "ellos"}{r.data.lastContact ? ` · último contacto ${r.data.lastContact}` : ""}</p>
      {r.data.nextStep && <p>Próximo paso: {r.data.nextStep}{r.data.nextDate ? ` (${r.data.nextDate})` : ""}</p>}
      {move && <p className="opp-badge warn">{r.data.turn === "yo" ? "Te toca a ti" : `Sin respuesta en ${remindDays}+ días: envía un seguimiento`}</p>}
      <div className="opp-actions">
        <Button variant="secondary" onClick={() => { navigator.clipboard?.writeText(followupMessage(r.data, language)).then(() => setCopied(r.id)).catch(() => setCopied("")); }}>{copied === r.id ? "Mensaje copiado" : "Copiar mensaje de seguimiento"}</Button>
        <Button variant="secondary" onClick={act(() => update(r, { turn: r.data.turn === "yo" ? "ellos" : "yo", lastContact: today() }, "Turno actualizado"))}>{r.data.turn === "yo" ? "Ya respondí" : "Me respondieron"}</Button>
        <Select labelHidden label="Cambiar etapa" value={r.data.stage ?? stages[0]} onChange={value => act(() => update(r, { stage: value }, "Etapa actualizada"))()} options={stages.map(st => ({ id: st, label: st }))} />
        <Button variant="secondary" onClick={act(() => update(r, { closed: true }, "Proceso cerrado"))}>Cerrar proceso</Button>
        <Button variant="danger" size="sm" onClick={act(() => remove(r))}>Eliminar</Button>
      </div>
    </article>; })}</div>
  </section></LocalizedClient>;
}

function Results({ records, stages, profile }: { records: Rec[]; stages: string[]; profile: Profile | null }) {
  const f = funnel(records, stages); const pace = appliedPace(records);
  const daily = profile?.dailyGoal ?? 5, weekly = profile?.weeklyGoal ?? daily * 5; const top = f.steps[0]?.count || 0;
  return <LocalizedClient><section className="opp-section opp-results">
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
  </section></LocalizedClient>;
}

function Processes({ records, stages, update, act }: { records: Rec[]; stages: string[] } & Pick<Ops, "update" | "act">) {
  if (records.length === 0) return <LocalizedClient><p className="opp-empty">Cuando marques una vacante como «Ya apliqué», aparecerá aquí.</p></LocalizedClient>;
  return <LocalizedClient><section className="opp-section"><div className="opp-pipeline">{stages.map(stage => { const items = records.filter(r => (r.data.stage ?? stages[0]) === stage); return <div key={stage} className="opp-column"><h2>{stage} <span>{items.length}</span></h2>
    {items.map(r => { const at = stages.indexOf(stage); return <article key={r.id} className="opp-chip"><strong>{r.data.company}</strong><span>{r.data.title}</span>
      <div className="opp-actions">{at > 0 && <Button variant="ghost" size="sm" onClick={act(() => update(r, { stage: stages[at - 1] }, "Etapa actualizada"))}>← Atrás</Button>}
        {at < stages.length - 1 && <Button variant="ghost" size="sm" onClick={act(() => update(r, { stage: stages[at + 1], respondedOn: r.data.respondedOn ?? (at === 0 ? today() : undefined) }, "Etapa actualizada"))}>Avanzar →</Button>}</div></article>; })}
  </div>; })}</div></section></LocalizedClient>;
}

const OFFER_FIELDS: [string, string, "number" | "text"][] = [["officeDays", "Días de oficina por semana", "number"], ["commuteCost", "Costo de traslado por día", "number"], ["commuteMinutes", "Minutos de traslado por día", "number"], ["vouchers", "Vales al mes", "number"], ["savingsFund", "Fondo de ahorro al mes (tu parte que recibes)", "number"], ["aguinaldoDays", "Días de aguinaldo", "number"], ["vacationDays", "Días de vacaciones", "number"], ["vacationPremium", "Prima vacacional %", "number"], ["variable", "Variable o bono mensual promedio", "number"], ["other", "Otras prestaciones", "text"]];

function Offers({ records, create, update, remove, act }: { records: Rec[] } & Ops) {
  const [editing, setEditing] = useState<Rec | "new" | null>(null);
  const best = Math.max(0, ...records.map(r => monthlyTakeHome(r.data).total));
  return <LocalizedClient><section className="opp-section">
    <div className="opp-toolbar"><p className="opp-lead">Compara ofertas por lo que te queda al mes, no solo por el sueldo.</p><Button onClick={() => setEditing(editing ? null : "new")}>{editing ? "Cerrar" : "Agregar oferta"}</Button></div>
    {editing && <form key={editing === "new" ? "new" : editing.id} className="card opp-form" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const d = formData(form);
      act(async () => { if (editing === "new") await create("offer", d); else await update(editing, d, "Oferta actualizada"); setEditing(null); })(); }}>
      <div className="opp-grid">
        <TextField label="Empresa" name="company" defaultValue={editing !== "new" ? editing.data.company : ""} isRequired /><TextField label="Puesto" name="title" defaultValue={editing !== "new" ? editing.data.title : ""} />
        <TextField label="Monto mensual" name="amount" defaultValue={editing !== "new" ? editing.data.amount : ""} isRequired inputMode="numeric" />
        <Select label="El monto es" name="amountKind" defaultValue={editing !== "new" ? editing.data.amountKind ?? "bruto" : "bruto"} options={[{ id: "bruto", label: "Bruto (antes de impuestos)" }, { id: "neto", label: "Neto (lo que recibes)" }]} />
        <Select label="Forma de pago" name="payScheme" defaultValue={editing !== "new" ? editing.data.payScheme ?? "nomina" : "nomina"} options={[...(["nomina", "honorarios", "resico"] as PayScheme[]).map((s) => ({ id: String(s), label: String(SCHEME_LABEL[s]) }))]} />
        <Select label="Modalidad" name="modality" defaultValue={editing !== "new" ? editing.data.modality ?? "" : ""} options={[{ id: "", label: "Sin dato" }, ...MODALITIES.map((m) => ({ id: String(m), label: String(m === "hibrido" ? "Híbrido" : m[0].toUpperCase() + m.slice(1)) }))]} />
        {OFFER_FIELDS.map(([k, l, t]) => <label key={k}>{l}<input name={k} type={t} min={t === "number" ? 0 : undefined} defaultValue={editing !== "new" ? editing.data[k] ?? "" : ""} /></label>)}
        <Select label="¿De dónde sale el dato?" name="source" defaultValue={editing !== "new" ? editing.data.source ?? "entrevista" : "entrevista"} options={[...DATA_SOURCES.map((s) => ({ id: String(s), label: String(s[0].toUpperCase() + s.slice(1)) }))]} />
      </div>
      <Checkbox className="opp-check" defaultSelected={editing !== "new" && !!editing.data.sgmm} name="sgmm">Incluye seguro de gastos médicos mayores</Checkbox>
      <TextArea label="Nota" name="note" defaultValue={editing !== "new" ? editing.data.note ?? "" : ""} rows={2} />
      <Button type="submit">Guardar oferta</Button>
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
      <div className="opp-actions"><Button variant="secondary" onClick={() => setEditing(r)}>Editar</Button><Button variant="danger" size="sm" onClick={act(() => remove(r))}>Eliminar</Button></div>
    </article>; })}</div>
  </section></LocalizedClient>;
}

function Taxes({ profile, year, notes }: { profile: Profile | null; year: number; notes: string[] }) {
  const [amount, setAmount] = useState(profile?.goal ?? 30000); const [mode, setMode] = useState<"gross" | "net">("gross"); const [deductions, setDeductions] = useState(0);
  const rows = (["nomina", "honorarios", "resico"] as PayScheme[]).map(s => { const gross = mode === "gross" ? amount : netToGross(amount, s, { deductions }); return grossToNet(gross, s, { deductions }); });
  return <LocalizedClient><section className="opp-section">
    <div className="card opp-form">
      <h2>Simulador de bruto a neto · {year}</h2>
      <p className="opp-warning" role="note">Es una estimación para comparar opciones, no un cálculo fiscal. Confírmalo con tu contador o en el portal del SAT.</p>
      <div className="opp-grid">
        <TextField label="Monto mensual" value={String(amount ?? "")} onChange={e => setAmount(Math.max(0, Number(e) || 0))} inputMode="numeric" />
        <Select label="Ese monto es" value={mode} onChange={e => setMode(e as "gross" | "net")} options={[{ id: "gross", label: "Bruto: quiero saber mi neto" }, { id: "net", label: "Neto: quiero saber qué bruto pedir" }]} />
        <TextField label="Gastos deducibles al mes (honorarios)" value={String(deductions ?? "")} onChange={e => setDeductions(Math.max(0, Number(e) || 0))} inputMode="numeric" />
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
  </section></LocalizedClient>;
}
