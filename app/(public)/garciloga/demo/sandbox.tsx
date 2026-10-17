"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { DECISION_CASES, DEMO_SCENARIOS, DEMO_STEPS, PRODUCT_AREAS } from "../content";
import styles from "../showcase.module.css";
import SharePreviewLink from "../share-preview-link";

type Area = keyof typeof DEMO_SCENARIOS;
type StatusFilter = "Todo" | "Pendiente" | "Completado";
const areas = PRODUCT_AREAS.map(area => area.id) as Area[];

export default function DemoSandbox({ initialArea }: { initialArea?: string }) {
  const [area, setArea] = useState<Area>(areas.find(candidate => candidate === initialArea) ?? "personas");
  const [filter, setFilter] = useState<StatusFilter>("Todo");
  const [step, setStep] = useState(() => Math.max(0, DEMO_STEPS.findIndex(item => item.area === initialArea)));
  const [answer, setAnswer] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const selected = DEMO_SCENARIOS[area];
  const decision = DECISION_CASES[area];
  const rows = selected.rows.filter(row => filter === "Todo" || row.status === filter);

  // Back/Forward must restore the selected demo without reloading or persisting data.
  useEffect(() => {
    function restoreFromHistory() {
      const query = new URLSearchParams(window.location.search);
      const restored = areas.find(candidate => candidate === query.get("area")) ?? "personas";
      setArea(restored);
      setStep(DEMO_STEPS.findIndex(item => item.area === restored));
      setFilter("Todo");
      setAnswer(null);
      setRevealed(false);
    }
    window.addEventListener("popstate", restoreFromHistory);
    return () => window.removeEventListener("popstate", restoreFromHistory);
  }, []);

  function choose(next: Area) {
    // Keep a shareable deep link in sync without navigating or refetching data.
    // Only known keys from PRODUCT_AREAS can reach this code path.
    // Rebuild from an allowlist: do not retain unrelated or sensitive URL params.
    const nextQuery = new URLSearchParams();
    nextQuery.set("area", next);
    const canonicalSearch = "?" + nextQuery.toString();
    if (window.location.search !== canonicalSearch || window.location.hash) {
      window.history.pushState(null, "", window.location.pathname + canonicalSearch);
    }
    setArea(next);
    setStep(DEMO_STEPS.findIndex(item => item.area === next));
    setFilter("Todo");
    setAnswer(null);
    setRevealed(false);
  }
  function goToStep(next: number) { choose(DEMO_STEPS[next].area); }
  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % areas.length;
    else if (event.key === "ArrowLeft") next = (index + areas.length - 1) % areas.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = areas.length - 1;
    else return;
    event.preventDefault();
    choose(areas[next]);
    const tabs = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[next]?.focus();
  }

  return <section className={styles.sandbox} aria-label="Demostración interactiva de Garciloga">
    <div className={styles.sandboxNotice} role="note"><span className={styles.dot} /><strong>Modo demostración</strong><span>Datos 100% ficticios · Sin conexión a tus sistemas</span></div>
    <div className={styles.shareStrip}><SharePreviewLink key={area} kind="area" value={area} /></div>
    <div className={styles.guide}>
      <div><p className={styles.eyebrow}>Recorrido guiado · {step + 1} de {DEMO_STEPS.length}</p><h2>{DEMO_STEPS[step].title}</h2><p>{DEMO_STEPS[step].description}</p></div>
      <div className={styles.guideControls}><button type="button" disabled={step===0} onClick={()=>goToStep(step-1)}>Anterior</button><button type="button" onClick={()=>goToStep((step+1)%DEMO_STEPS.length)}>{step===DEMO_STEPS.length-1?"Reiniciar":"Siguiente"} <span aria-hidden="true">→</span></button></div>
    </div>
    <div className={styles.demoWindow}>
      <div className={styles.demoTopline}><span>G / <b>Panel de ejemplo</b></span><span>Organización ficticia · Equipo Atlas</span></div>
      <div role="tablist" aria-label="Áreas del tablero" className={styles.demoTabs}>
        {PRODUCT_AREAS.map((item,index)=><button id={"garciloga-tab-"+item.id} key={item.id} type="button" role="tab" aria-controls="garciloga-demo-panel" aria-selected={area===item.id} tabIndex={area===item.id?0:-1} onKeyDown={event=>handleTabKey(event,index)} onClick={()=>choose(item.id)}>{item.short}</button>)}
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">Área seleccionada: {selected.title}.</p>
      <div id="garciloga-demo-panel" role="tabpanel" aria-labelledby={"garciloga-tab-"+area} tabIndex={0} className={styles.demoContent}>
        <div className={styles.demoTitle}><div><p className={styles.eyebrow}>{selected.headline}</p><h3>{selected.title}</h3></div><span className={styles.mockTag}>Ejemplo ilustrativo</span></div>
        <div className={styles.metricGrid}>
          <div className={styles.primaryMetric}><span>{selected.metric}</span><strong>{selected.value}</strong></div>
          <div className={styles.secondaryMetric}><span>Atención sugerida</span><strong>{selected.change}</strong><small>Referencia ficticia, sin cálculo en vivo</small></div>
        </div>
        <div className={styles.recordHeading}><h4>Actividad de muestra</h4><div role="group" aria-label="Filtrar actividades" className={styles.filterGroup}>{(["Todo","Pendiente","Completado"] as const).map(item=><button type="button" key={item} aria-pressed={filter===item} onClick={()=>setFilter(item)}>{item}</button>)}</div></div>
        <ul className={styles.recordList}>{rows.map(row=><li key={row.title}><span className={styles.recordGlyph} aria-hidden="true">↗</span><span className={styles.recordDetail}><strong>{row.title}</strong><small>{row.detail}</small></span><span className={row.status==="Pendiente"?styles.pending:styles.completed}>{row.status}</span></li>)}</ul>
        <p className={styles.filterSummary} role="status" aria-live="polite">Mostrando {rows.length} de {selected.rows.length} actividades ficticias · Filtro: {filter}</p>
        {rows.length===0&&<p className={styles.emptyState}>No hay actividades para este filtro en la muestra.</p>}
        <form className={styles.decisionLab} onSubmit={event => { event.preventDefault(); if (answer !== null) setRevealed(true); }}>
          <p className={styles.eyebrow}>Practica una decisión · Ejemplo ficticio</p>
          <fieldset>
            <legend>{decision.question}</legend>
            <div className={styles.decisionOptions}>
              {decision.choices.map((choice, index) => (
                <label key={choice} className={styles.decisionOption}>
                  <input type="radio" name={"garciloga-choice-"+area} value={index} checked={answer===index} onChange={()=>{setAnswer(index);setRevealed(false);}} />
                  <span>{choice}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <button type="submit" className={styles.decisionButton} disabled={answer===null}>Revisar decisión</button>
          {revealed && answer !== null && <p role="status" aria-live="polite" className={styles.decisionFeedback}>
            <strong>{answer === decision.correct ? "Buena decisión." : "Hay una opción más adecuada."}</strong> {decision.explanation}
          </p>}
          <p className={styles.finePrint}>Ejercicio ilustrativo sin calificación ni almacenamiento de respuestas.</p>
        </form>
      </div>
    </div>
  </section>;
}
