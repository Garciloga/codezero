"use client";
import LocalizedContent from "../../components/localization/client";
import StateMessage from "../../components/state-message";
export default function TeamError({reset}:{reset:()=>void}){
  return <LocalizedContent><main className="wrap">
    <StateMessage kind="error" headingLevel={1} title="No pudimos cargar el equipo" detail="Intenta nuevamente. No se muestran métricas incompletas.">
      <button className="btn" type="button" onClick={reset}>Volver a intentar</button>
    </StateMessage>
  </main></LocalizedContent>;
}
