"use client";
import LocalizedContent from "../../components/localization/client";
import StateMessage from "../../components/state-message";
import { Button } from "../../ui";
export default function TeamError({reset}:{reset:()=>void}){
  return <LocalizedContent><main className="wrap">
    <StateMessage kind="error" headingLevel={1} title="No pudimos cargar el equipo">
      <p>Intenta nuevamente. No se muestran métricas incompletas.</p>
      <Button onClick={reset}>Volver a intentar</Button>
    </StateMessage>
  </main></LocalizedContent>;
}
