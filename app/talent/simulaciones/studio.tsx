"use client";
import { useState } from "react";
import type {
  PerformanceReport,
  reviewedReport,
} from "../../../lib/talent/simulations/adapter.ts";
import type { CaseKey } from "../../../lib/talent/simulations/catalog.ts";
import {
  CRITERIA,
  type Criterion,
} from "../../../lib/talent/simulations/rubric.ts";
import styles from "./studio.module.css";
type View = {
  finished: boolean;
  stage: number;
  total: number;
  title: string;
  node: string;
  choices: { id: string; label: string }[];
  consequence?: {
    before: Record<string, number>;
    after: Record<string, number>;
    triggered: number;
  } | null;
};
type DisplayReport = PerformanceReport | ReturnType<typeof reviewedReport>;
type ArenaView = {
  teams: number;
  prompt: string;
  criteria: {
    criterion: Criterion;
    scores: { simulationId: string; score: number }[];
  }[];
};
type WhatIfView = {
  policy: string;
  score: number;
  context: PerformanceReport["context"];
};
const metricText = (m: Record<string, number>) =>
  `confianza del interlocutor: ${m.trust ?? 0}; pendientes: ${m.backlog ?? 0}`;
export default function SimulationStudio({
  cases,
}: {
  cases: { key: CaseKey; title: string }[];
}) {
  const [organizationId, setOrganizationId] = useState(""),
    [applicationId, setApplicationId] = useState("");
  const [caseId, setCaseId] = useState<CaseKey>("customer_support"),
    [mode, setMode] = useState("individual");
  const [token, setToken] = useState(""),
    [view, setView] = useState<View | null>(null),
    [report, setReport] = useState<DisplayReport | null>(null);
  const [reason, setReason] = useState(""),
    [choice, setChoice] = useState(""),
    [confidence, setConfidence] = useState(50),
    [guided, setGuided] = useState(false);
  const [rationale, setRationale] = useState(""),
    [adjustments, setAdjustments] = useState<
      Partial<Record<Criterion, { score: number; reason: string }>>
    >({});
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [completed, setCompleted] = useState<string[]>([]),
    [arena, setArena] = useState<ArenaView | null>(null);
  const [whatIf, setWhatIf] = useState<WhatIfView | null>(null),
    [assessmentId, setAssessmentId] = useState("");
  async function send(action: string, extra: Record<string, unknown> = {}) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/talent/simulations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organizationId,
          applicationId,
          action,
          token,
          ...extra,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo guardar.");
      if (data.token) {
        setToken(data.token);
        setView(data.view);
        setChoice("");
        setReason("");
      }
      if (action === "start") {
        setReport(null);
        setRationale("");
        setAdjustments({});
        setWhatIf(null);
      }
      if (data.report) {
        setReport(data.report);
        setCompleted((old) => [...old, data.token].slice(-12));
      }
      if (data.assessmentId)
        setMessage(
          "Revisión guardada en Evidence Room. ID: " + data.assessmentId,
        );
      if (data.arena) setArena(data.arena);
      if (data.counterfactual) setWhatIf(data.counterfactual);
      if (data.reviewedReport) {
        setReport(data.reviewedReport);
        setToken("");
        setView(null);
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Error de conexión. Puedes reintentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className={styles.studio}>
      <header>
        <p>GARCILOGA TALENT · SIMULATION STUDIO</p>
        <h1>Decisiones que conservan contexto</h1>
        <p>
          Simulaciones ficticias para evaluación facilitada. Rúbrica
          experimental pendiente de validación. Los resultados necesitan
          revisión humana.
        </p>
      </header>
      <section aria-labelledby="setup">
        <h2 id="setup">Preparar evaluación</h2>
        <fieldset disabled={busy || (!!view && !view.finished)}>
          <legend>Expediente autorizado y caso</legend>
          <label>
            Organización
            <input
              required
              value={organizationId}
              onChange={(e) => {
                setOrganizationId(e.target.value);
                setCompleted([]);
                setArena(null);
                setView(null);
                setToken("");
                setReport(null);
              }}
              placeholder="UUID de organización"
            />
          </label>
          <label>
            Postulación
            <input
              required
              value={applicationId}
              onChange={(e) => {
                setApplicationId(e.target.value);
                setCompleted([]);
                setArena(null);
                setView(null);
                setToken("");
                setReport(null);
              }}
              placeholder="UUID de postulación"
            />
          </label>
          <label>
            Puesto
            <select
              aria-label="Puesto"
              value={caseId}
              onChange={(e) => setCaseId(e.target.value as CaseKey)}
            >
              {cases.map((c) => (
                <option value={c.key} key={c.key}>
                  {c.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Modalidad
            <select
              aria-label="Modalidad"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="individual">Roleplay individual</option>
              <option value="team">
                Team Scenario Simulator · decisión colectiva
              </option>
            </select>
          </label>
        </fieldset>
        <button
          disabled={
            busy ||
            !organizationId ||
            !applicationId ||
            (!!view && !view.finished)
          }
          onClick={() => send("start", { case: caseId, mode })}
        >
          Iniciar simulación
        </button>
        <p>
          El facilitador registra las decisiones. En equipo, documenta roles,
          desacuerdos y consenso en cada justificación; la puntuación describe
          al equipo, sin atribuir competencias a personas.
        </p>
      </section>
      <section aria-labelledby="criteria">
        <h2 id="criteria">Criterios de observación</h2>
        {CRITERIA.map((c) => (
          <p key={c.key}>
            <strong>
              {c.title} · {c.weight}%.
            </strong>{" "}
            {c.anchor}
          </p>
        ))}
      </section>
      {view && !view.finished && (
        <section aria-labelledby="scene" aria-busy={busy}>
          <p>
            Etapa {view.stage} de {view.total} · dificultad creciente
          </p>
          <progress
            max={view.total}
            value={view.stage - 1}
            aria-label="Etapas completadas"
          />
          <h2 id="scene">{view.title}</h2>
          {view.consequence && (
            <p>
              Consecuencia de la decisión anterior: confianza del interlocutor{" "}
              {view.consequence.before.trust} → {view.consequence.after.trust};
              pendientes {view.consequence.before.backlog} →{" "}
              {view.consequence.after.backlog}. Efectos diferidos activados:{" "}
              {view.consequence.triggered}. Son métricas ficticias del caso.
            </p>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send("decide", {
                command: {
                  requestId: crypto.randomUUID(),
                  node: view.node,
                  choice,
                  reason,
                  confidence,
                  assistance: guided ? "guided" : "independent",
                },
              });
            }}
          >
            <fieldset disabled={busy}>
              <legend>Tu decisión</legend>
              {view.choices.map((c) => (
                <label className={styles.option} key={c.id}>
                  <input
                    type="radio"
                    required
                    name="choice"
                    checked={choice === c.id}
                    onChange={() => setChoice(c.id)}
                  />
                  {c.label}
                </label>
              ))}
              <label>
                Justificación: prioridad, evidencia, límites y seguimiento
                <textarea
                  required
                  minLength={10}
                  maxLength={300}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <label>
                Confianza declarada: {confidence}%
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={confidence}
                  onChange={(e) => setConfidence(Number(e.target.value))}
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={guided}
                  onChange={(e) => setGuided(e.target.checked)}
                />{" "}
                Recibí ayuda del facilitador
              </label>
              <button disabled={!choice || reason.trim().length < 10}>
                Registrar decisión y ver consecuencia
              </button>
            </fieldset>
          </form>
        </section>
      )}
      {report && (
        <section aria-labelledby="report">
          <h2 id="report">
            Recorrido y desempeño simulado · {report.score}/100
          </h2>
          <p>
            {report.scope} Versión {report.version}; {report.rubric}. No
            constituye una decisión de contratación.
          </p>
          {report.criteria.map((c) => (
            <p key={c.key}>
              <strong>
                {c.title}: {c.score}/100
              </strong>{" "}
              · {c.observations} observaciones. {c.explanation}
              {"originalScore" in c && (
                <>
                  {" "}
                  Puntuación original: {c.originalScore}.{" "}
                  {c.adjustmentReason ?? "Confirmada sin ajuste."}
                </>
              )}
            </p>
          ))}
          {"review" in report && (
            <p>
              <strong>Revisión humana registrada:</strong>{" "}
              {report.review.rationale}
            </p>
          )}
          <ol>
            {report.decisions.map((d, i) => (
              <li key={d.chapter + d.node}>
                <details>
                  <summary>
                    Decisión {i + 1} · etapa {d.stage}: {d.label}
                  </summary>
                  <p>{d.scene}</p>
                  <p>{d.reason}</p>
                  <p>
                    Modalidad:{" "}
                    {d.assistance === "guided" ? "con ayuda" : "independiente"}.
                    Confianza declarada: {d.confidence}%.
                  </p>
                  <p>
                    Consecuencias inmediatas: {metricText(d.immediate)}. Estado
                    posterior: {metricText(d.after)}. Efectos diferidos
                    activados: {d.triggered.length}.
                  </p>
                  <p>
                    {d.carry
                      ? "Se conserva un compromiso sin verificar para las siguientes etapas."
                      : "No se añade un compromiso sin verificar."}
                  </p>
                  <h3>Alternativas del mismo punto</h3>
                  {d.alternatives.map((a) => (
                    <p key={a.id}>
                      {a.label}: efecto inmediato en {metricText(a.immediate)};{" "}
                      {a.later.length
                        ? "deja consecuencias diferidas para el siguiente paso."
                        : "sin efecto diferido adicional."}
                    </p>
                  ))}
                </details>
              </li>
            ))}
          </ol>
          <details>
            <summary>Contexto entre etapas y ramas visitadas</summary>
            {report.context.map((c, i) => (
              <p key={c.chapter}>
                Etapa {i + 1}:{" "}
                {c.before.length
                  ? "recibe compromisos pendientes de verificación."
                  : "sin alertas previas."}{" "}
                Resultado:{" "}
                {c.terminal === "recovery"
                  ? "recuperación de una promesa anterior"
                  : "traspaso registrado"}
                . {metricText(c.metrics)}.
              </p>
            ))}
          </details>
          <h3>Talent Gap Bridge</h3>
          {report.gapBridge.length ? (
            report.gapBridge.map((g) => (
              <p key={g.criterion}>
                {g.practice} Referencia: {g.topic}. {g.action}
              </p>
            ))
          ) : (
            <p>
              Revisar decisiones con un facilitador y practicar una alternativa.
              No se ha demostrado dominio profesional.
            </p>
          )}
          {token && (
            <>
              <h3>Explorar otra decisión</h3>
              <p>
                Se cambia el primer paso y después se verifica en todos los
                pasos. Es una continuación ilustrativa, sin alterar el recorrido
                observado.
              </p>
              <button
                disabled={busy}
                onClick={() =>
                  send("counterfactual", {
                    decision: 0,
                    alternative:
                      report.decisions[0].choice === "verify"
                        ? "coordinate"
                        : "verify",
                  })
                }
              >
                Ver alternativa y consecuencias futuras
              </button>
              {whatIf && (
                <div>
                  <p>
                    {whatIf.policy} Puntuación ilustrativa: {whatIf.score}/100.
                  </p>
                  {whatIf.context.map((c, i) => (
                    <p key={c.chapter}>
                      Etapa {i + 1}:{" "}
                      {c.terminal === "recovery"
                        ? "requiere recuperación"
                        : "traspaso registrado"}
                      ; {metricText(c.metrics)}.
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
          {token && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send("save", { review: { rationale, adjustments } });
              }}
            >
              <h3>Revisión humana</h3>
              <fieldset disabled={busy}>
                <legend>Confirmar o ajustar por criterio</legend>
                {CRITERIA.map((c) => (
                  <div key={c.key}>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!adjustments[c.key]}
                        onChange={(e) =>
                          setAdjustments((old) => {
                            const next = { ...old };
                            if (e.target.checked)
                              next[c.key] = {
                                score: report.criteria.find(
                                  (x) => x.key === c.key,
                                )!.score,
                                reason: "",
                              };
                            else delete next[c.key];
                            return next;
                          })
                        }
                      />{" "}
                      Ajustar {c.title}
                    </label>
                    {adjustments[c.key] && (
                      <>
                        <label>
                          Nueva puntuación
                          <input
                            type="number"
                            required
                            min="0"
                            max="100"
                            value={adjustments[c.key]!.score}
                            onChange={(e) =>
                              setAdjustments((old) => ({
                                ...old,
                                [c.key]: {
                                  ...old[c.key]!,
                                  score: Number(e.target.value),
                                },
                              }))
                            }
                          />
                        </label>
                        <label>
                          Motivo del ajuste
                          <textarea
                            required
                            minLength={10}
                            maxLength={300}
                            value={adjustments[c.key]!.reason}
                            onChange={(e) =>
                              setAdjustments((old) => ({
                                ...old,
                                [c.key]: {
                                  ...old[c.key]!,
                                  reason: e.target.value,
                                },
                              }))
                            }
                          />
                        </label>
                      </>
                    )}
                  </div>
                ))}
                <label>
                  Justificación de revisión
                  <textarea
                    required
                    minLength={10}
                    maxLength={600}
                    value={rationale}
                    onChange={(e) => setRationale(e.target.value)}
                  />
                </label>
                <button>Guardar revisión en Evidence Room</button>
              </fieldset>
            </form>
          )}
          <button
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([JSON.stringify(report, null, 2)], {
                  type: "application/json",
                }),
              );
              const a = document.createElement("a");
              a.href = url;
              a.download = "simulation-" + report.simulationId + ".json";
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Descargar informe{" "}
            {report.reviewRequired ? "provisional" : "revisado"}
          </button>
        </section>
      )}
      <section>
        <h2>Recuperar Evidence Room</h2>
        <label>
          ID de evaluación guardada
          <input
            value={assessmentId}
            onChange={(e) => setAssessmentId(e.target.value)}
          />
        </label>
        <button
          disabled={
            busy ||
            !assessmentId ||
            !organizationId ||
            !applicationId ||
            (!!view && !view.finished)
          }
          onClick={() => send("load", { assessmentId })}
        >
          Abrir informe revisado
        </button>
      </section>
      <section>
        <h2>Team Challenge Arena</h2>
        <p>
          Completa dos recorridos del mismo caso en este expediente para
          contrastar decisiones y acordar entrenamiento. No genera rankings de
          contratación.
        </p>
        <button
          disabled={busy || completed.length < 2}
          onClick={() => send("arena", { tokens: completed })}
        >
          Comparar recorridos completados ({completed.length})
        </button>
        {arena && (
          <div>
            <p>{arena.prompt}</p>
            {arena.criteria.map((c) => (
              <div key={c.criterion}>
                <h3>{CRITERIA.find((x) => x.key === c.criterion)?.title}</h3>
                {c.scores.map((s, i) => (
                  <p key={s.simulationId}>
                    Recorrido {i + 1}: {s.score}/100 antes de revisión humana.
                  </p>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
      <p role="status" aria-live="polite">
        {busy ? "Procesando…" : message}
      </p>
    </main>
  );
}
