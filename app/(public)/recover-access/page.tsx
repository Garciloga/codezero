"use client";
import { FormEvent, useMemo, useRef, useState } from "react";
import Link from "next/link";
import LocalizedContent from "../../components/localization/client";
import { createBrowserSupabase } from "../../../lib/supabase";
import { requestAccountRecovery } from "../../../lib/account-recovery-request";

export default function RecoverAccessPage() {
  const supabase = useMemo(() => createBrowserSupabase(), []);
  const pending = useRef(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [invalidEmail, setInvalidEmail] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const input = event.currentTarget.elements.namedItem("email") as HTMLInputElement;
    if (!input.validity.valid || !email.trim()) {
      setInvalidEmail(true); input.focus(); return;
    }
    pending.current = true; setBusy(true); setMessage(""); setInvalidEmail(false);
    try { setMessage(await requestAccountRecovery(supabase.auth, email, window.location.origin)); }
    finally { pending.current = false; setBusy(false); }
  }
  return <LocalizedContent><main className="wrap"><section className="card public-login" aria-labelledby="recovery-title">
    <h1 id="recovery-title">Recupera tu acceso</h1>
    <p>Escribe tu correo. Si corresponde a una cuenta, recibirás instrucciones para establecer una nueva contraseña.</p>
    <form method="post" action="/recover-access" className="grid" onSubmit={submit} noValidate aria-busy={busy}>
      <label htmlFor="recovery-email">Correo electrónico</label>
      <input id="recovery-email" name="email" type="email" autoComplete="email" required maxLength={254}
        value={email} onChange={event => { setEmail(event.target.value); setInvalidEmail(false); }} disabled={busy}
        aria-invalid={invalidEmail} aria-describedby={invalidEmail ? "recovery-email-error" : undefined} />
      {invalidEmail && <p id="recovery-email-error" role="alert">Escribe un correo electrónico válido.</p>}
      <button type="submit" className="btn" disabled={busy} style={{minHeight:44}}>{busy ? "Estamos procesando tu solicitud…" : "Enviar instrucciones"}</button>
    </form>
    {message && <p role="status" aria-live="polite">{message}</p>}
    <p className="muted">Abre el enlace en este mismo navegador. Si no lo encuentras, revisa spam y evita solicitarlo repetidamente.</p>
    <Link className="btn secondary" style={{minHeight:44}} href="/login">Volver a iniciar sesión</Link>
  </section></main></LocalizedContent>;
}
