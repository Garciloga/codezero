"use client";

import LocalizedClient from "./localization/client";
import { microlearningPlan } from "../../lib/academic-microlearning";

type Props = {
  role: string;
  passed: readonly string[];
  onOpenSample: (sampleId: string) => void;
};

/** Preparación de 3 minutos: no acredita habilidades ni altera el progreso guardado. */
export default function AcademicMicrolearning({ role, passed, onOpenSample }: Props) {
  const items = microlearningPlan(role, passed);
  if (!items.length) return null;
  return (
    <LocalizedClient><section className="card" aria-labelledby="microlearning-heading" style={{ marginTop: 24 }}>
      <h2 id="microlearning-heading">Microlecciones y repaso por objetivo</h2>
      <p>
        Tres minutos por tema, con una práctica sugerida según las muestras que has explorado.
        Esto es orientación para estudiar; no califica exámenes, no acredita competencias y
        el calendario de repaso con fechas está en «Repaso programado».
      </p>
      <div className="grid grid2">
        {items.map(item => (
          <article className="card" key={item.skill} style={{ minWidth: 0 }}>
            <p className="muted">{item.minutes} min · {item.mode === "reinforce" ? "Refuerzo" : "Exploración"}</p>
            <h3>{item.label}</h3>
            <p><strong>Objetivo:</strong> {item.objective}</p>
            <p>{item.explored} de {item.available} muestras exploradas. {item.reason}</p>
            <details>
              <summary>Leer la microlección</summary>
              <p>{item.example}</p>
              <p><strong>Para pensar:</strong> {item.reflection}</p>
            </details>
            <p>
              <a className="btn secondary" href={"#sample-" + item.sampleId}
                onClick={() => onOpenSample(item.sampleId)}>
                Practicar: {item.sampleTitle}
              </a>
            </p>
          </article>
        ))}
      </div>
    </section></LocalizedClient>
  );
}
