import LocalizedContent from './localization/server';
export default function ProductWalkthrough(){return <LocalizedContent><aside className="card launch-preview" aria-label="Recorrido ilustrativo de aprendizaje">
  <p className="public-eyebrow">Tu siguiente paso</p><h2>De una decisión a una evidencia</h2><p className="muted">Recorrido ilustrativo · datos ficticios</p>
  <div className="launch-preview-top"><span className="pill">Customer Success</span><span className="pill">Práctica por puesto</span></div>
  <details open><summary>01 · Entiende el problema</summary><p>Un cliente reporta un retraso. Confirma el alcance, el impacto y los datos que faltan antes de responder.</p></details>
  <details><summary>02 · Elige y explica tu decisión</summary><p>Compara alternativas, define el siguiente contacto y justifica tu respuesta con hechos verificables.</p></details>
  <details><summary>03 · Reúne evidencia y vuelve a practicar</summary><p>Entrega tu análisis, revisa el feedback disponible y refuerza las competencias de tu ruta.</p></details>
  <p className="muted">Abre cada paso para explorar el flujo. Los avances reales se consultan en tu cuenta.</p>
</aside></LocalizedContent>;}
