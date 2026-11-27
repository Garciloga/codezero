"use client";
import LocalizedContent from "./components/localization/client";
import {useEffect} from "react";
import Link from "next/link";
import StateMessage from "./components/state-message";
import { Button } from "./ui";

export default function ErrorPage({error,reset}:{error:Error&{digest?:string};reset:()=>void}){
  useEffect(()=>{console.error("Garciloga page error",error);},[error]);
  return <LocalizedContent><main className="wrap"><div className="ds-error-wrap">
    <StateMessage kind="error" headingLevel={1} title="Algo no salió como esperábamos">
      <p>Puedes volver a intentarlo. Si el problema continúa, regresa a tu panel.</p>
      <div className="ds-state-actions">
        <Button onClick={()=>reset()}>Reintentar</Button>
        <Link className="btn secondary" href="/dashboard">Mi Garciloga</Link>
        <Link className="btn secondary" href="/help">Centro de ayuda</Link>
      </div>
    </StateMessage>
  </div></main></LocalizedContent>;
}
