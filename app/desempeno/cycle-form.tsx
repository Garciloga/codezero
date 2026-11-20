"use client";
import { useLanguage } from "../components/localization/provider";
import { performanceText } from "../../lib/perf/i18n";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createReviewCycle } from "./actions";
import s from "./desempeno.module.css";
import { REVIEW_360_MIN } from "../../lib/plan-layout-composer";
import { layoutLabel } from "../../lib/plan-layout-i18n";

export function CycleForm({ organizations, peerCoverage }: { organizations: { id: string; label: string }[]; peerCoverage?: Record<string, number | null> }) {
  const {locale}=useLanguage();
  const t=(value:string)=>performanceText(locale,value);
  const router = useRouter();
  const [organizationId, setOrganizationId] = useState(organizations[0]?.id ?? "");
  const [name, setName] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [includesPeers, setIncludesPeers] = useState(true);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <form className={s.cycleForm} onSubmit={event => {
    event.preventDefault(); setError("");
    start(async () => {
      const response = await createReviewCycle({ organizationId, name, startsOn, endsOn, includesPeers });
      if (!response.ok) { setError(response.error); return; }
      router.push("/desempeno?empresa=" + encodeURIComponent(organizationId) + "&ciclo=" + encodeURIComponent(response.data.cycleId));
      router.refresh();
    });
  }}>
    <label>Empresa<select className={s.input} value={organizationId} onChange={e=>setOrganizationId(e.target.value)}>
      {organizations.map(org => <option key={org.id} value={org.id}>{org.label}</option>)}
    </select></label>
    <label>Nombre del período<input className={s.input} maxLength={120} required minLength={2} value={name} onChange={e=>setName(e.target.value)} placeholder="Evaluación anual 2026" /></label>
    <label>Inicio<input className={s.input} type="date" required value={startsOn} onChange={e=>setStartsOn(e.target.value)}/></label>
    <label>Fin<input className={s.input} type="date" min={startsOn || undefined} required value={endsOn} onChange={e=>setEndsOn(e.target.value)}/></label>
    <label className={s.cycleToggle}><input type="checkbox" checked={includesPeers} onChange={e=>setIncludesPeers(e.target.checked)} /> Permitir evaluación 360°</label>
    {includesPeers && typeof peerCoverage?.[organizationId] === "number" && peerCoverage[organizationId]! < REVIEW_360_MIN &&
      <p role="note" className={s.muted}>{layoutLabel(locale.startsWith("en") ? "en" : locale.startsWith("pt") ? "pt" : locale.startsWith("fr") ? "fr" : "es-MX", "review360_blocked")} ({peerCoverage[organizationId]}/{REVIEW_360_MIN})</p>}
    {error && <p role="alert" className={s.bad}>{error}</p>}
    <button className={s.btn} disabled={pending || !organizationId || !name.trim() || !startsOn || !endsOn} type="submit">{pending ? "Creando..." : "Abrir período"}</button>
  </form>;
}
