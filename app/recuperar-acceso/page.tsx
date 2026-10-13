"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import LocalizedContent from "../components/localization/client";
import BrandLogo from "../components/brand-logo";
import { createBrowserSupabase } from "../../lib/supabase";
import { requestAccountRecovery } from "../../lib/account-recovery-request";

/**
 * Independent recovery entry point: no previous password or current session.
 * The provider decides whether to send a link; the UI never exposes existence.
 */
export default function RecuperarAcceso() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      setMessage(await requestAccountRecovery(
        createBrowserSupabase().auth, email, window.location.origin
      ));
    } finally {
      setBusy(false);
    }
  }

  return <LocalizedContent><main className="wrap">
    <div className="card public-login">
      <p className="document-brand"><BrandLogo /></p>
      <h1>Recuperar acceso</h1>
      <p className="muted">Escribe el correo de tu cuenta. No necesitas la contraseña anterior.</p>
      <form className="grid" onSubmit={submit} aria-busy={busy}>
        <div>
          <label htmlFor="recovery-email"><b>Correo electrónico</b></label>
          <input id="recovery-email" name="email" type="email" autoComplete="email" required
            maxLength={254} value={email} disabled={busy}
            onChange={event => setEmail(event.target.value)} />
        </div>
        <button className="btn" type="submit" disabled={busy}>
          {busy ? "Procesando..." : "Solicitar enlace de recuperación"}
        </button>
      </form>
      {message && <p className="public-form-message" role="status" aria-live="polite">{message}</p>}
      <p className="muted">Si no recibes instrucciones, revisa spam o contacta a soporte. Evita enviar solicitudes repetidas.</p>
      <Link className="btn secondary" href="/login">Volver a iniciar sesión</Link>
    </div>
  </main></LocalizedContent>;
}
