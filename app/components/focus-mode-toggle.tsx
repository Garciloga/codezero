"use client";
import LocalizedClient from "./localization/client";

/** UX-06: explicit switch; hiding chrome never changes progress or permissions. */
export default function FocusModeToggle({active,onToggle}:{active:boolean;onToggle:()=>void}){
  return <LocalizedClient><button type="button" className="focus-mode-toggle" aria-pressed={active} onClick={onToggle}>
    {active?"Salir del modo concentración":"Modo concentración"}
  </button></LocalizedClient>;
}
