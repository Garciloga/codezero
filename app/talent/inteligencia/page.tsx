"use client";

import { useRef, useState } from "react";
import published from "../../../lib/position-curricula/published.json";
import type {
  Snapshot,
  Scenario,
  Report,
  Cell,
} from "../../../lib/talent/intelligence/engine";
import type { recruitingIntelligence } from "../../../lib/talent/intelligence/engine";
import styles from "./workforce.module.css";

type Observation = ReturnType<typeof recruitingIntelligence>;
type History = { id: string; created_at: string; engine_version: string };
const emptyScenario: Scenario = {
  name: "Plan de crecimiento",
  months: 12,
  demandMultiplier: 1,
  changes: [],
  transfers: [],
};
const blankCell: Cell = {
  key: "equipo-1",
  department: "Operaciones",
  position: "customer_success",
  headcount: 0,
  demand: 0,
  capacityPerPerson: 1,
  skills: {},
  costs: {
    monthlySalaryCents: null,
    hireCents: null,
    trainCents: null,
    automateCents: null,
    currency: "MXN",
  },
  available: null,
  trainable: null,
  trainingMonths: null,
};
const display = (value: number | null | undefined, suffix = "") =>
  value === null || value === undefined
    ? "Sin datos"
    : `${Math.round(value * 100) / 100}${suffix}`;

export default function IntelligencePage() {
  const [org, setOrg] = useState(""),
    [client, setClient] = useState("");
  const [observed, setObserved] = useState<Observation | null>(null),
    [history, setHistory] = useState<History[]>([]),
    [report, setReport] = useState<Report | null>(null);
  const [cells, setCells] = useState(JSON.stringify([blankCell], null, 2)),
    [scenarioText, setScenarioText] = useState(
      JSON.stringify(emptyScenario, null, 2),
    );
  const [reference, setReference] = useState(""),
    [date, setDate] = useState(""),
    [limitations, setLimitations] = useState("");
  const [authorized, setAuthorized] = useState(false),
    [exportAuthorized, setExportAuthorized] = useState(false);
  const [signals, setSignals] = useState(
    '{"turnover":null,"hiringData":{"processes":[],"market":[]}}',
  );
  const [message, setMessage] = useState(
      "Selecciona la organización y la empresa cliente para consultar datos autorizados.",
    ),
    [busy, setBusy] = useState(false);
  const revision = useRef(0);
  function resetScope() {
    revision.current++;
    setSignals('{"turnover":null,"hiringData":{"processes":[],"market":[]}}');
    setScenarioText(JSON.stringify(emptyScenario, null, 2));
    setObserved(null);
    setHistory([]);
    setReport(null);
    setCells(JSON.stringify([blankCell], null, 2));
    setReference("");
    setDate("");
    setLimitations("");
    setAuthorized(false);
    setExportAuthorized(false);
    setBusy(false);
    setMessage("Ámbito cambiado. Consulta de nuevo para verificar acceso.");
  }
  const endpoint = `/api/talent/intelligence?organizationId=${encodeURIComponent(org)}&clientId=${encodeURIComponent(client)}`;
  async function call(body?: unknown, download = false) {
    const generation = ++revision.current;
    setBusy(true);
    setMessage("Consultando…");
    try {
      const response = await fetch(endpoint, {
        method: body ? "POST" : "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (generation !== revision.current) return;
      if (!response.ok) {
        const data = await response.json();
        throw Error(
          data.error === "TALENT_DISABLED"
            ? "Centro deshabilitado. Requiere habilitación en QA."
            : data.error === "INTELLIGENCE_FORBIDDEN" ||
                data.error === "TALENT_FORBIDDEN"
              ? "Acceso no autorizado para esta empresa."
              : "No se pudo completar. Revisa los datos y la disponibilidad del servicio.",
        );
      }
      if (download) {
        const blob = await response.blob();
        if (generation !== revision.current) return;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "talent-intelligence.json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      } else {
        const data = await response.json();
        if (generation !== revision.current) return;
        if (data.observed) setObserved(data.observed);
        if (data.history) setHistory(data.history);
        if (data.report) setReport(data.report);
        if (data.id)
          setHistory((old) => [
            {
              id: data.id,
              created_at: new Date().toISOString(),
              engine_version: data.report.version,
            },
            ...old,
          ]);
      }
      setMessage(
        download
          ? "Exportación autorizada registrada."
          : "Consulta completada. Los escenarios requieren revisión humana.",
      );
    } catch (error) {
      if (generation === revision.current) {
        setReport(null);
        setMessage(
          error instanceof Error ? error.message : "Servicio no disponible.",
        );
      }
    } finally {
      if (generation === revision.current) setBusy(false);
    }
  }
  function run(action: "save" | "simulate") {
    try {
      const extra = JSON.parse(signals);
      if (
        Object.keys(extra).some((k) => !["turnover", "hiringData"].includes(k))
      )
        throw Error("Invalid signals");
      const snapshot: Snapshot = {
        ...extra,
        organizationId: org,
        clientId: client,
        source: { reference, observedAt: date, limitations },
        cells: JSON.parse(cells),
      };
      void call({
        action,
        snapshot,
        scenario: JSON.parse(scenarioText),
        authorizedData: authorized,
      });
    } catch {
      setMessage("El JSON de estructura o escenario no es válido.");
    }
  }
  function preset(multiplier: number, name: string) {
    setScenarioText(
      JSON.stringify(
        { ...emptyScenario, name, demandMultiplier: multiplier },
        null,
        2,
      ),
    );
    setReport(null);
  }
  let groups: Cell[] = [];
  try {
    const value = JSON.parse(cells);
    if (Array.isArray(value))
      groups = value.filter(
        (g) => g && typeof g === "object" && !Array.isArray(g),
      );
  } catch {}
  function updateGroup(index: number, patch: Partial<Cell>) {
    setCells(
      JSON.stringify(
        groups.map((g, i) => (i === index ? { ...g, ...patch } : g)),
        null,
        2,
      ),
    );
    setReport(null);
  }
  let plan: Scenario | null = null;
  try {
    plan = JSON.parse(scenarioText);
  } catch {}
  function updatePlan(patch: Partial<Scenario>) {
    if (plan) setScenarioText(JSON.stringify({ ...plan, ...patch }, null, 2));
    setReport(null);
  }
  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>GARCILOGA TALENT · INTELLIGENCE</p>
        <header className="gx-heading"><h1>
          Decisiones con contexto.
          <br />
          Equipos preparados para crecer.
        </h1></header>
        <p>
          Digital Workforce Twin: describe tu estructura, compara alternativas y
          revisa sus límites antes de actuar.
        </p>
        <span className={styles.badge}>
          Soporte a decisiones · Revisión humana obligatoria
        </span>
      </header>
      <section className={styles.panel} aria-labelledby="scope-title">
        <h2 id="scope-title">Empresa autorizada</h2>
        <div className={styles.grid}>
          <label>
            Organización (UUID)
            <input
              value={org}
              onChange={(e) => {
                resetScope();
                setOrg(e.target.value);
              }}
              autoComplete="off"
            />
          </label>
          <label>
            Cliente CRM (UUID)
            <input
              value={client}
              onChange={(e) => {
                resetScope();
                setClient(e.target.value);
              }}
              autoComplete="off"
            />
          </label>
        </div>
        <button disabled={busy || !org || !client} onClick={() => void call()}>
          Consultar dashboard e historial
        </button>
        <p role="status" aria-live="polite">
          {message}
        </p>
      </section>
      <nav className={styles.nav} aria-label="Módulos de inteligencia">
        <a href="#dashboard">Dashboard</a>
        <a href="#twin">Workforce Twin</a>
        <a href="#radar">Demand Radar</a>
        <a href="#market">Salary &amp; Market</a>
        <a href="#history">Historial</a>
      </nav>
      <section id="dashboard" className={styles.panel}>
        <p className={styles.eyebrow}>DATOS OBSERVADOS</p>
        <h2>Talent Intelligence Dashboard</h2>
        <div className={styles.grid}>
          <article>
            <h3>Vacantes</h3>
            <strong>{display(observed?.vacancies)}</strong>
          </article>
          <article>
            <h3>Aperturas activas</h3>
            <strong>{display(observed?.openings)}</strong>
          </article>
          <article>
            <h3>Postulaciones</h3>
            <strong>{display(observed?.applications)}</strong>
          </article>
          <article>
            <h3>Tiempo de contratación</h3>
            <strong>{display(observed?.averageTimeToHireDays, " días")}</strong>
            <p>
              {observed?.timeSamples ?? 0} observaciones; desde postulación
              hasta contratación.
            </p>
          </article>
        </div>
        <h3>Hiring Intelligence Benchmark</h3>
        <p>
          Referencia interna de esta empresa; sin estadísticas externas
          inferidas.
        </p>
        {observed && (
          <>
            <div className={styles.table}>
              <table>
                <caption>
                  Conversión por cohortes con eventos registrados
                </caption>
                <thead>
                  <tr>
                    <th>Transición</th>
                    <th>Casos</th>
                    <th>Conversión</th>
                  </tr>
                </thead>
                <tbody>
                  {observed.conversions.map((c) => (
                    <tr key={c.from}>
                      <td>
                        {c.from} → {c.to}
                      </td>
                      <td>
                        {c.numerator} / {c.denominator}
                      </td>
                      <td>
                        {display(c.rate === null ? null : c.rate * 100, "%")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>
              Fuente: {observed.source} · Registros:{" "}
              {observed.firstObservedAt ?? "Sin fecha"} —{" "}
              {observed.lastObservedAt ?? "Sin fecha"}
            </p>
            {observed.limitations.map((l) => (
              <p key={l}>{l}</p>
            ))}
          </>
        )}
        <p>
          Costos por proceso y fuentes de candidatos: sin datos autorizados en
          el adaptador actual.
        </p>
      </section>
      <section id="twin" className={styles.panel}>
        <p className={styles.eyebrow}>SUPUESTOS EXPLÍCITOS</p>
        <h2>Digital Workforce Twin · Workforce Planner</h2>
        <p>
          Introduce grupos agregados por departamento y posición. No incluyas
          nombres, contactos, identificadores personales ni atributos sensibles.
          Las capacidades deben compartir la misma unidad y período.
        </p>
        <div className={styles.grid}>
          <label>
            Fuente empresarial verificable
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Referencia del informe autorizado"
            />
          </label>
          <label>
            Fecha de observación
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <label>
            Limitaciones de los datos
            <input
              value={limitations}
              onChange={(e) => setLimitations(e.target.value)}
            />
          </label>
        </div>
        <details>
          <summary>Posiciones oficiales y formato</summary>
          <ul>
            {published.map((p) => (
              <li key={p.key}>
                {p.title}: <code>{p.key}</code>
              </li>
            ))}
          </ul>
          <p>
            headcount: personas actuales; demand: carga del período;
            capacityPerPerson: carga por persona. Costos en centavos y una
            moneda por grupo; null significa desconocido. skills admite las
            claves de competencias existentes y nivel 1–4, expected,
            evidenceCount y weight. Un nivel requiere al menos tres evidencias.
            available y trainable son conteos autorizados declarados, no
            predicciones.
          </p>
          <p>
            changes: cell, hires, losses, trained, automatedCapacity. transfers:
            from, to, count, kind (promotion o reorganization). Las
            transferencias descuentan capacidad en el grupo de origen. trained
            no crea capacidad por sí solo.
          </p>
        </details>
        {groups.map((g, i) => (
          <fieldset className={styles.group} key={i}>
            <legend>Grupo {i + 1}</legend>
            <div className={styles.grid}>
              <label>
                Departamento
                <input
                  value={g.department ?? ""}
                  onChange={(e) =>
                    updateGroup(i, { department: e.target.value })
                  }
                />
              </label>
              <label>
                Posición
                <select
                  value={g.position ?? ""}
                  onChange={(e) => updateGroup(i, { position: e.target.value })}
                >
                  {published.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Personas actuales
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={g.headcount ?? 0}
                  onChange={(e) =>
                    updateGroup(i, { headcount: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                Carga del período
                <input
                  type="number"
                  min="0"
                  value={g.demand ?? 0}
                  onChange={(e) =>
                    updateGroup(i, { demand: e.target.valueAsNumber })
                  }
                />
              </label>
              <label>
                Capacidad por persona
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  value={g.capacityPerPerson ?? 1}
                  onChange={(e) =>
                    updateGroup(i, {
                      capacityPerPerson: e.target.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                Talento disponible declarado
                <input
                  type="number"
                  min="0"
                  value={g.available ?? ""}
                  onChange={(e) =>
                    updateGroup(i, {
                      available:
                        e.target.value === "" ? null : e.target.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                Personas que pueden capacitarse
                <input
                  type="number"
                  min="0"
                  max={g.headcount}
                  value={g.trainable ?? ""}
                  onChange={(e) =>
                    updateGroup(i, {
                      trainable:
                        e.target.value === "" ? null : e.target.valueAsNumber,
                    })
                  }
                />
              </label>
              <label>
                Meses de capacitación
                <input
                  type="number"
                  min="0"
                  value={g.trainingMonths ?? ""}
                  onChange={(e) =>
                    updateGroup(i, {
                      trainingMonths:
                        e.target.value === "" ? null : e.target.valueAsNumber,
                    })
                  }
                />
              </label>
            </div>
            <p>
              Clave para movimientos: {g.key}. Costos y evidencia de
              competencias se pueden importar en los datos avanzados.
            </p>
            <button
              onClick={() => {
                setCells(
                  JSON.stringify(
                    groups.filter((_, n) => n !== i),
                    null,
                    2,
                  ),
                );
                setReport(null);
              }}
            >
              Quitar grupo {i + 1}
            </button>
          </fieldset>
        ))}
        <button
          onClick={() => {
            setCells(
              JSON.stringify(
                [...groups, { ...blankCell, key: crypto.randomUUID() }],
                null,
                2,
              ),
            );
            setReport(null);
          }}
        >
          Añadir departamento y posición
        </button>
        <details>
          <summary>
            Importar estructura, competencias y costos agregados
          </summary>
          <label>
            Estructura empresarial
            <textarea
              aria-label="Estructura empresarial"
              rows={16}
              value={cells}
              onChange={(e) => {
                setCells(e.target.value);
                setReport(null);
              }}
              spellCheck={false}
            />
          </label>
        </details>
        <details>
          <summary>
            Importar indicadores autorizados de rotación, procesos y mercado
          </summary>
          <p>
            turnover: departures, averageHeadcount, months, source.
            hiringData.processes: sourceKey
            (manual/referral/job_board/career_site/import), applications, hires,
            costCents, currency, timeToHireDays y source. hiringData.market:
            position, location, currency, annualSalaryCents (mínimo cinco
            observaciones agregadas) y source. Cada source exige reference,
            observedAt y limitations. No incluir personas; conserva null cuando
            no haya datos.
          </p>
          <label>
            Agregados con procedencia
            <textarea
              aria-label="Agregados con procedencia"
              rows={10}
              value={signals}
              onChange={(e) => {
                setSignals(e.target.value);
                setReport(null);
              }}
              spellCheck={false}
            />
          </label>
        </details>
        <div className={styles.actions}>
          <button onClick={() => preset(1, "Situación actual")}>Base</button>
          <button onClick={() => preset(2, "Duplicar clientes")}>
            Duplicar clientes
          </button>
          <button
            onClick={() => preset(1.25, "Incremento de demanda del 25 %")}
          >
            Demanda +25 %
          </button>
        </div>
        <div className={styles.grid}>
          <label>
            Nombre del escenario
            <input
              value={plan?.name ?? ""}
              onChange={(e) => updatePlan({ name: e.target.value })}
            />
          </label>
          <label>
            Horizonte en meses
            <input
              type="number"
              min="1"
              max="60"
              value={plan?.months ?? 12}
              onChange={(e) => updatePlan({ months: e.target.valueAsNumber })}
            />
          </label>
          <label>
            Multiplicador de demanda
            <input
              type="number"
              min="0"
              max="20"
              step="0.05"
              value={plan?.demandMultiplier ?? 1}
              onChange={(e) =>
                updatePlan({ demandMultiplier: e.target.valueAsNumber })
              }
            />
          </label>
        </div>
        <details>
          <summary>Movimientos, promociones, pérdidas y automatización</summary>
          <label>
            Supuestos del escenario
            <textarea
              aria-label="Supuestos del escenario"
              rows={12}
              value={scenarioText}
              onChange={(e) => {
                setScenarioText(e.target.value);
                setReport(null);
              }}
              spellCheck={false}
            />
          </label>
        </details>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={authorized}
            onChange={(e) => setAuthorized(e.target.checked)}
          />
          Confirmo autorización para usar estos datos agregados de la empresa
          seleccionada.
        </label>
        <div className={styles.actions}>
          <button
            disabled={busy || !authorized || !observed}
            onClick={() => run("simulate")}
          >
            Simular escenario
          </button>
          <button
            disabled={busy || !authorized || !observed}
            onClick={() => run("save")}
          >
            Simular y guardar en historial
          </button>
        </div>
      </section>
      <section id="radar" className={styles.panel}>
        <p className={styles.eyebrow}>RESULTADOS HIPOTÉTICOS</p>
        <h2>Talent Demand Radar · Reporte ejecutivo</h2>
        {!report ? (
          <p>
            Ejecuta un escenario con datos autorizados para evaluar necesidades,
            habilidades y alternativas.
          </p>
        ) : (
          <>
            <h3>{report.scenario.name}</h3>
            <p>
              Horizonte: {report.scenario.months} meses · Necesidad adicional:{" "}
              {report.totalAdditionalPeople} personas bajo los supuestos
              declarados.
            </p>
            <p>
              Fuente: {report.source.reference} · Fecha:{" "}
              {report.source.observedAt} · Limitaciones:{" "}
              {report.source.limitations}
            </p>
            <div className={styles.grid}>
              {report.departments.map((d) => (
                <article key={d.department}>
                  <h3>{d.department}</h3>
                  <strong>{d.additionalPeople} adicionales</strong>
                  <p>{d.headcount} personas tras los movimientos simulados.</p>
                </article>
              ))}
            </div>
            {report.rows.map((r) => (
              <article className={styles.result} key={r.key}>
                <h3>
                  {r.department} ·{" "}
                  {published.find((p) => p.key === r.position)?.title}
                </h3>
                <p>
                  {r.critical
                    ? "Revisión de posición crítica requerida."
                    : "Capacidad cubierta bajo este escenario."}{" "}
                  Brecha: {r.shortage} · Disponibilidad declarada:{" "}
                  {display(r.available)} · Desarrollo interno posible:{" "}
                  {display(r.canDevelop)}
                </p>
                <p>{r.explanation}</p>
                <h4>Matching explicable y brechas</h4>
                <p>
                  Afinidad agregada: {display(r.match.score, "%")} · Cobertura
                  de evidencia:{" "}
                  {display(
                    r.match.coverage === null ? null : r.match.coverage * 100,
                    "%",
                  )}
                </p>
                <ul>
                  {r.match.explanation.map((e) => (
                    <li key={e.skill}>
                      {e.skill}: observado {display(e.observed)} / objetivo{" "}
                      {e.expected}; brecha {display(e.gap)}; {e.evidenceCount}{" "}
                      evidencias; peso {e.weight}.
                    </li>
                  ))}
                </ul>
                <p>{r.match.limitation}</p>
                {r.academy && (
                  <p>
                    Academia: revisar programa {r.academy.position} del catálogo
                    oficial. Revisión editorial pendiente; sin inscripción
                    automática.{" "}
                    <a href={r.academy.href}>Revisar ruta en Academia</a>
                  </p>
                )}
                <h4>Contratar, capacitar o automatizar</h4>
                <p>
                  {r.alternatives.currency} · Contratar:{" "}
                  {display(
                    r.alternatives.hireCents === null
                      ? null
                      : r.alternatives.hireCents / 100,
                  )}{" "}
                  · Capacitar:{" "}
                  {display(
                    r.alternatives.trainCents === null
                      ? null
                      : r.alternatives.trainCents / 100,
                  )}{" "}
                  para {display(r.canDevelop)} personas · Automatizar:{" "}
                  {display(
                    r.alternatives.automateCents === null
                      ? null
                      : r.alternatives.automateCents / 100,
                  )}
                  , capacidad declarada {r.alternatives.automateCapacity}.
                </p>
                <p>{r.alternatives.limitation}</p>
                <p>{r.trainingLimitation}</p>
              </article>
            ))}
            {report.limitations.map((l) => (
              <p key={l}>{l}</p>
            ))}
            <p>
              Rotación:{" "}
              {report.turnover
                ? display(report.turnover.rate * 100, "%")
                : "Sin datos autorizados. No se infiere riesgo individual."}
            </p>
          </>
        )}
      </section>
      <section id="market" className={styles.panel}>
        <h2>Salary &amp; Market Intelligence</h2>
        <p>
          Rangos publicados por esta empresa; moneda separada y periodicidad no
          informada. No equivalen a salarios del mercado.
        </p>
        {observed?.salaries.map((group) => (
          <article key={group.currency}>
            <h3>{group.currency}</h3>
            {group.samples.length ? (
              group.samples.map((s, i) => (
                <p key={i}>
                  {display(s.minCents === null ? null : s.minCents / 100)} –{" "}
                  {display(s.maxCents === null ? null : s.maxCents / 100)}
                </p>
              ))
            ) : (
              <p>Sin rangos completos.</p>
            )}
          </article>
        ))}
        {report?.hiring ? (
          <>
            <h3>Agregados autorizados importados · Observados</h3>
            {report.hiring.market.map((m, i) => (
              <article key={i}>
                <p>
                  {m.position} · {m.location} · {m.currency} · Mediana anual:{" "}
                  {display(m.medianCents / 100)} · Muestra: {m.samples}
                </p>
                <p>
                  Fuente: {m.source.reference} · {m.source.observedAt} ·{" "}
                  {m.source.limitations}
                </p>
              </article>
            ))}
            {report.hiring.processes.map((p, i) => (
              <article key={i}>
                <h4>Fuente de candidatos: {p.sourceKey}</h4>
                <p>
                  Contrataciones: {p.hires}/{p.applications} · Conversión:{" "}
                  {display(
                    p.conversion === null ? null : p.conversion * 100,
                    "%",
                  )}{" "}
                  · Costo por contratación ({p.currency}):{" "}
                  {display(
                    p.costPerHireCents === null
                      ? null
                      : p.costPerHireCents / 100,
                  )}{" "}
                  · Tiempo: {display(p.averageTimeToHireDays, " días")}
                </p>
                <p>
                  Fuente: {p.source.reference} · {p.source.observedAt} ·{" "}
                  {p.source.limitations}
                </p>
              </article>
            ))}
            <p>{report.hiring.limitations}</p>
          </>
        ) : (
          <p>
            Benchmark externo, tendencias y oferta laboral: sin fuente
            verificable conectada.
          </p>
        )}
      </section>
      <section id="history" className={styles.panel}>
        <h2>Historial y exportación autorizada</h2>
        <label className={styles.check}>
          <input
            type="checkbox"
            checked={exportAuthorized}
            onChange={(e) => setExportAuthorized(e.target.checked)}
          />
          Autorizo exportar el reporte agregado para el uso empresarial
          permitido.
        </label>
        <p>
          Últimos 50 escenarios. La descarga registra un evento de auditoría.
        </p>
        {history.length === 0 ? (
          <p>Sin escenarios consultados.</p>
        ) : (
          history.map((h) => (
            <article className={styles.result} key={h.id}>
              <p>
                {new Date(h.created_at).toLocaleString("es")} ·{" "}
                {h.engine_version}
              </p>
              <div className={styles.actions}>
                <button
                  disabled={busy}
                  onClick={() => void call({ action: "replay", id: h.id })}
                >
                  Revisar escenario
                </button>
                <button
                  disabled={busy || !exportAuthorized}
                  onClick={() =>
                    void call(
                      {
                        action: "export",
                        id: h.id,
                        authorizedExport: exportAuthorized,
                      },
                      true,
                    )
                  }
                >
                  Exportar JSON
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </main>
  );
}
