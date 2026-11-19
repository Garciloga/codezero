"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createScreeningCase } from "./actions";
import s from "./screening.module.css";

export function NewCaseForm({ organizationId }: { organizationId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [role, setRole] = useState("");
  const [error, setError] = useState(""); const [link, setLink] = useState("");
  return <>
    <form className={s.form} onSubmit={e => { e.preventDefault(); setError(""); setLink("");
      start(async () => {
        const r = await createScreeningCase({ organizationId, candidateName: name, candidateEmail: email, roleName: role });
        if (!r.ok) { setError(r.error); return; }
        setLink(`${window.location.origin}/screening/consentimiento?token=${r.data.consentToken}`);
        setName(""); setEmail(""); setRole(""); router.refresh();
      }); }}>
      <label>Nombre de la persona candidata<input className={s.input} required minLength={2} maxLength={160} value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Correo<input className={s.input} type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Puesto<input className={s.input} required minLength={2} maxLength={160} value={role} onChange={e => setRole(e.target.value)} /></label>
      <button className={s.btn} type="submit" disabled={pending}>Crear caso</button>
    </form>
    {error && <p role="alert" className={s.err}>{error}</p>}
    {link && <div role="status">
      <p className={s.ok}>Caso creado. Copia este enlace privado y envíalo a la persona candidata por un canal seguro. Solo se muestra esta vez y vence en 14 días.</p>
      <p className={s.code}>{link}</p>
      <p className={s.muted}>Garciloga no envía este enlace por correo automáticamente.</p>
    </div>}
  </>;
}
