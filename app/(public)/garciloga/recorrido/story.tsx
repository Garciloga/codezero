"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { STORY_STEPS } from "./content";
import styles from "../showcase.module.css";
import SharePreviewLink from "../share-preview-link";

type DisplayMode = "observacion" | "siguiente";

export default function Storyboard({ initialIndex = 0 }: { initialIndex?: number }) {
  const safeIndex = Number.isFinite(initialIndex) ? Math.min(STORY_STEPS.length - 1, Math.max(0, Math.trunc(initialIndex))) : 0;
  const [active, setActive] = useState(safeIndex);
  const [mode, setMode] = useState<DisplayMode>("observacion");
  const step = STORY_STEPS[active];

  // Restore the correct fictional step when navigating browser history.
  useEffect(() => {
    function restoreFromHistory() {
      const requested = new URLSearchParams(window.location.search).get("etapa");
      const restored = STORY_STEPS.findIndex(item => item.id === requested);
      setActive(restored === -1 ? 0 : restored);
      setMode("observacion");
    }
    window.addEventListener("popstate", restoreFromHistory);
    return () => window.removeEventListener("popstate", restoreFromHistory);
  }, []);

  function selectStep(index: number) {
    if (index < 0 || index >= STORY_STEPS.length) return;
    // Only allow the known storyline stage IDs in the shareable deep link.
    // Keep only this fictitious stage; never propagate unrelated query data.
    const query = new URLSearchParams();
    query.set("etapa", STORY_STEPS[index].id);
    const canonicalSearch = "?" + query.toString();
    if (window.location.search !== canonicalSearch || window.location.hash) {
      window.history.pushState(null, "", window.location.pathname + canonicalSearch);
    }
    setActive(index);
    setMode("observacion");
  }

  function onStageKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % STORY_STEPS.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index + STORY_STEPS.length - 1) % STORY_STEPS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = STORY_STEPS.length - 1;
    else return;
    event.preventDefault();
    selectStep(next);
    event.currentTarget.closest("ol")?.querySelectorAll<HTMLButtonElement>("button")[next]?.focus();
  }

  return <section aria-label="Recorrido ilustrativo de Garciloga" className={styles.journeyShell}>
    <div className={styles.journeyIntro}>
      <p><span className={styles.journeyBadge}>Sin datos reales</span> Este recorrido presenta cuatro pantallas independientes conectadas únicamente por una historia ficticia.</p>
      <p className={styles.journeyDisclaimer}>Paso {active + 1} de {STORY_STEPS.length}</p>
    </div>
    <p className={styles.srOnly} role="status" aria-live="polite" aria-atomic="true">Etapa {active + 1} de {STORY_STEPS.length}. {step.module}: {step.title}.</p>
    <progress className={styles.journeyProgress} value={active + 1} max={STORY_STEPS.length} aria-label="Progreso del recorrido" />
    <ol className={styles.journeySteps} aria-label="Etapas del recorrido">
      {STORY_STEPS.map((item, index) => (
        <li key={item.id}>
          <button type="button" onClick={() => selectStep(index)} onKeyDown={event => onStageKey(event, index)}
            aria-current={index === active ? "step" : undefined}>
            <span className={styles.journeyStepNumber}>ETAPA 0{index + 1}</span>
            <span className={styles.journeyStepName}>{item.module}</span>
          </button>
        </li>
      ))}
    </ol>
    <div className={styles.journeyScene}>
      <article className={styles.journeyNarrative}>
        <p className={styles.eyebrow}>Etapa {active + 1} · {step.module}</p>
        <h2>{step.title}</h2>
        <p>{step.subtitle}</p>
        <div className={styles.journeySwitch} role="group" aria-label="Perspectiva del escenario">
          <button type="button" aria-pressed={mode === "observacion"} onClick={() => setMode("observacion")}>Situación</button>
          <button type="button" aria-pressed={mode === "siguiente"} onClick={() => setMode("siguiente")}>Próximo paso</button>
        </div>
        <div className={styles.journeyText} role="status" aria-live="polite" aria-atomic="true">
          {mode === "observacion" ? <>
            <h3>Qué se observa</h3>
            <p>{step.observation}</p>
          </> : <>
            <h3>Qué se propondría</h3>
            <p>{step.recommendation}</p>
          </>}
        </div>
        <p className={styles.journeyDisclaimer}>{step.note}</p>
        <SharePreviewLink key={step.id} kind="etapa" value={step.id} />
        <nav aria-label="Profundizar en esta etapa" className={styles.journeyLinks}>
          <Link href={"/garciloga/modulos/" + step.area}>Conocer el área <span aria-hidden="true">↗</span></Link>
          <Link href={"/garciloga/demo?area=" + step.area}>Ver su tablero ficticio <span aria-hidden="true">→</span></Link>
        </nav>
      </article>
      <aside className={styles.journeyMock} aria-label="Ficha de información ficticia">
        <p className={styles.eyebrow}>Maqueta de trabajo · No operativa</p>
        <div className={styles.journeyMetric}><strong>{step.metric}</strong><span>{step.metricCaption}</span></div>
        <h3>Evento ilustrativo</h3>
        <p>{step.event}</p>
      </aside>
    </div>
    <div className={styles.journeyControls}>
      <button type="button" disabled={active === 0} onClick={() => selectStep(active - 1)}>← Etapa anterior</button>
      <span className={styles.journeyDisclaimer}>Escenario de prueba · {active + 1}/{STORY_STEPS.length}</span>
      <button type="button" onClick={() => selectStep(active === STORY_STEPS.length - 1 ? 0 : active + 1)}>
        {active === STORY_STEPS.length - 1 ? "Reiniciar recorrido" : "Siguiente etapa →"}
      </button>
    </div>
  </section>;
}
