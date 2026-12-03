"use client";
import { useLanguage } from "../components/localization/provider";
import { performanceText } from "../../lib/perf/i18n";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createReviewCycle } from "./actions";
import s from "./desempeno.module.css";
import { parseDate } from "@internationalized/date";
import { Button, Checkbox, DatePicker, Select, TextField } from "../ui";

export function CycleForm({ organizations }: { organizations: { id: string; label: string }[] }) {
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
    <Select label="Empresa" value={organizationId} onChange={e=>setOrganizationId(e)} options={[...organizations.map((org) => ({ id: String(org.id), label: String(org.label) }))]} />
    <TextField label="Nombre del período" maxLength={120} minLength={2} placeholder="Evaluación anual 2026" value={name} onChange={e=>setName(e)} isRequired />
    <DatePicker label="Inicio" valueText={startsOn} onTextChange={e=>setStartsOn(e)} mark="required" />
    <DatePicker label="Fin" minValue={startsOn ? parseDate(startsOn) : undefined} valueText={endsOn} onTextChange={e=>setEndsOn(e)} mark="required" />
    <Checkbox className={s.cycleToggle} isSelected={includesPeers} onChange={e=>setIncludesPeers(e)}>Incluir evaluación de pares o de reportes directos (una de las dos)</Checkbox>
    {error && <p role="alert" className={s.bad}>{error}</p>}
    <Button type="submit" disabled={pending || !organizationId || !name.trim() || !startsOn || !endsOn}>{pending ? "Creando..." : "Abrir período"}</Button>
  </form>;
}
