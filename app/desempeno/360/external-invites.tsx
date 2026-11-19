"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { inviteExternalReviewer, revokeExternalInvitation } from "./actions";
import s from "../desempeno.module.css";

const TYPES: Record<string, string> = { client: "Cliente", vendor: "Proveedor", consultant: "Consultor", partner: "Socio", other: "Otro" };
const STATUS: Record<string, string> = { pending: "Pendiente", submitted: "Respondida", revoked: "Revocada" };
type Invite = { id: string; subjectId: string; email: string; type: string; status: string; expiresAt: string; expired: boolean };

export function ExternalInvites(props: { cycleId: string; open: boolean; people: { id: string; name: string }[]; invites: Invite[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [subject, setSubject] = useState(props.people[0]?.id ?? "");
  const [email, setEmail] = useState(""); const [type, setType] = useState("client"); const [days, setDays] = useState(7);
  const [error, setError] = useState(""); const [link, setLink] = useState("");
  const name = new Map(props.people.map(p => [p.id, p.name]));
  const waiting = props.invites.filter(i => i.status === "pending" && !i.expired).length;
  const expired = props.invites.filter(i => i.status === "pending" && i.expired).length;
  return <section className={s.panel} aria-labelledby="ext-h">
    <h2 id="ext-h">Evaluadores externos</h2>
    <p className={s.muted}>Clientes, proveedores o consultores responden por un enlace privado, sin cuenta ni acceso al directorio. Sus respuestas son confidenciales y solo se muestran promediadas, con 3 o más respuestas y al cerrar el ciclo.</p>
    {props.open && <>
      <form className={s.cycleForm} onSubmit={e => { e.preventDefault(); setError(""); setLink("");
        start(async () => {
          const r = await inviteExternalReviewer({ cycleId: props.cycleId, subjectId: subject, email, guestType: type, validDays: days });
          if (!r.ok) { setError(r.error); return; }
          setLink(`${window.location.origin}/feedback-externo?token=${r.data.token}`); setEmail(""); router.refresh();
        }); }}>
        <label>Persona evaluada<select className={s.input} value={subject} onChange={e => setSubject(e.target.value)}>
          {props.people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Correo de la persona externa<input className={s.input} type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Tipo<select className={s.input} value={type} onChange={e => setType(e.target.value)}>
          {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Vigencia (días)<input className={s.input} type="number" min={1} max={14} value={days} onChange={e => setDays(Number(e.target.value))} /></label>
        <button className={s.btn} type="submit" disabled={pending || !subject}>Crear invitación</button>
      </form>
      {link && <div role="status"><p className={s.ok}>Invitación creada. Copia el enlace y envíalo por un canal seguro; solo se muestra esta vez. Garciloga no lo envía automáticamente.</p>
        <p className={s.muted} style={{ wordBreak: "break-all" }}>{link}</p></div>}
    </>}
    {error && <p role="alert" className={s.err}>{error}</p>}
    <p className={s.muted}>Seguimiento: {waiting} pendientes vigentes · {expired} vencidas sin respuesta · {props.invites.filter(i => i.status === "submitted").length} respondidas. Para recordar, vuelve a compartir el enlace con la persona; si lo perdiste, revoca la invitación.</p>
    {props.invites.length > 0 && <ul className={s.list}>{props.invites.map(i => <li key={i.id}>
      <span className={s.name}>{name.get(i.subjectId) ?? "Persona del equipo"}</span>{" "}
      <span className={s.muted}>· {i.email} · {TYPES[i.type] ?? i.type} · {i.status === "pending" && i.expired ? "Vencida" : STATUS[i.status] ?? i.status} · vence {new Date(i.expiresAt).toLocaleDateString("es-MX")}</span>{" "}
      {i.status === "pending" && props.open && <button className={s.btnGhost} type="button" disabled={pending}
        onClick={() => start(async () => { const r = await revokeExternalInvitation(i.id); if (!r.ok) setError(r.error); router.refresh(); })}>Revocar</button>}
    </li>)}</ul>}
  </section>;
}
