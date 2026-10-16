"use client";

import LocalizedContent from "../components/localization/client";
import Link from "next/link";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { recoveryPasswordUpdater } from "../../lib/recovery-password-client";
import { observeRecoveryLink } from "../../lib/recovery-link";
import { updatePasswordForVerifiedRecovery, type VerifiedRecovery } from "../../lib/account-recovery-guard";
import { MINIMUM_NEW_PASSWORD_LENGTH } from "../../lib/account-password-policy";


type LinkStatus = "checking" | "ready" | "invalid" | "updated";

export default function ResetPasswordPage() {
  const supabase = useMemo(() => createBrowserSupabase(), []);
  const pending = useRef(false);
  const completed = useRef(false);
  const [linkStatus, setLinkStatus] = useState<LinkStatus>("checking");
  const [recovery, setRecovery] = useState<VerifiedRecovery | null>(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldError, setFieldError] = useState<"password" | "confirm" | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const observer = observeRecoveryLink(supabase.auth, window.location, url => {
      window.history.replaceState(window.history.state, "", url);
    }, state => {
      if (completed.current) return;
      setRecovery(state.proof);
      setLinkStatus(state.status);
    });
    return () => observer.dispose();
  }, [supabase]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || completed.current) return;
    setMsg("");
    setFieldError(null);
    if (linkStatus !== "ready" || !recovery) {
      setMsg("El enlace de recuperación es inválido o ha expirado. Solicita uno nuevo desde Iniciar sesión.");
      return;
    }
    if (password.length < MINIMUM_NEW_PASSWORD_LENGTH) {
      setFieldError("password");
      document.getElementById("new-password")?.focus();
      setMsg(`Usa una contraseña de al menos ${MINIMUM_NEW_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setFieldError("confirm");
      document.getElementById("confirm-password")?.focus();
      setMsg("Las contraseñas no coinciden.");
      return;
    }

    pending.current = true;
    setBusy(true);
    try {
      // Runtime guard verifies that recovery and current session still refer
      // to the same user before issuing any password mutation.
      const result = await updatePasswordForVerifiedRecovery(supabase.auth, recovery, password,
        recoveryPasswordUpdater(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!));
      if (result === "invalid-session") {
        setRecovery(null);
        setLinkStatus("invalid");
        setMsg("La sesión de recuperación cambió o expiró. Solicita un enlace nuevo.");
        return;
      }
      if (result !== "updated") {
        setMsg("No fue posible guardar la nueva contraseña. Solicita un enlace nuevo si este expiró.");
        return;
      }
      setPassword("");
      setConfirm("");
      completed.current = true;
      setRecovery(null);
      setLinkStatus("updated");
      // End only this recovery session. Do not claim other sessions were revoked.
      try {
        const signedOut = await supabase.auth.signOut({scope:"local"});
        if (signedOut.error) setMsg("La contraseña se actualizó, pero no pudimos confirmar el cierre de esta sesión. Vuelve a iniciar sesión para comprobar el acceso.");
      } catch {
        setMsg("La contraseña se actualizó, pero no pudimos confirmar el cierre de esta sesión. Vuelve a iniciar sesión para comprobar el acceso.");
      }
    } catch {
      setMsg("No fue posible completar la recuperación. Verifica tu conexión e inténtalo de nuevo.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <LocalizedContent><main className="wrap">
      <div className="card" style={{ maxWidth: 480, margin: "70px auto" }}>
        <span className="pill">SEGURIDAD</span>
        <h1>Establece una nueva contraseña</h1>
        {linkStatus === "updated" && <p role="status">Tu contraseña se actualizó. Ya puedes iniciar sesión.</p>}
        {linkStatus === "checking" && <p role="status">Verificando el enlace de recuperación…</p>}
        {linkStatus === "invalid" && (
          <p role="alert">El enlace es inválido o ha expirado. Solicita uno nuevo desde Iniciar sesión.</p>
        )}
        {linkStatus === "ready" && (
          <form method="post" action="/reset-password" onSubmit={submit} className="grid" aria-busy={busy}>
            <label htmlFor="new-password">Nueva contraseña</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={MINIMUM_NEW_PASSWORD_LENGTH}
              value={password} onChange={event => setPassword(event.target.value)} required disabled={busy} aria-invalid={fieldError === "password"} aria-describedby={fieldError === "password" ? "password-requirement reset-message" : "password-requirement"} />
            <label htmlFor="confirm-password">Confirmar nueva contraseña</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={MINIMUM_NEW_PASSWORD_LENGTH}
              value={confirm} onChange={event => setConfirm(event.target.value)} required disabled={busy} aria-invalid={fieldError === "confirm"} aria-describedby={fieldError === "confirm" ? "password-requirement reset-message" : "password-requirement"} />
            <p id="password-requirement">Usa una contraseña de al menos {MINIMUM_NEW_PASSWORD_LENGTH} caracteres.</p>
            <button className="btn" type="submit" style={{minHeight:44}} disabled={busy}>{busy ? "Guardando..." : "Guardar nueva contraseña"}</button>
          </form>
        )}
        {msg && <p id="reset-message" className="muted" role="status" aria-live="polite">{msg}</p>}
        <Link className="btn secondary" style={{minHeight:44}} href="/login">Volver a iniciar sesión</Link>
        {linkStatus === "invalid" && <p><Link href="/recover-access">Solicitar otro enlace</Link></p>}
      </div>
    </main></LocalizedContent>
  );
}
