"use client";

import LocalizedContent from "../components/localization/client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";

type LinkStatus = "checking" | "ready" | "invalid";

export default function ResetPasswordPage() {
  const supabase = createBrowserSupabase();
  const router = useRouter();
  const [linkStatus, setLinkStatus] = useState<LinkStatus>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    // Supabase can exchange a recovery PKCE code during browser client initialization.
    // Also listen for PASSWORD_RECOVERY, which may arrive after the page mounts.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === "PASSWORD_RECOVERY" && session?.user) {
        setLinkStatus("ready");
      }
    });

    void (async () => {
      const params = new URLSearchParams(window.location.search);
      if (params.has("error") || new URLSearchParams(window.location.hash.slice(1)).has("error")) {
        if (active) setLinkStatus("invalid");
        return;
      }
      const hashParams = new URLSearchParams(window.location.hash.slice(1));
      const tokenHash = params.get("token_hash") ?? hashParams.get("token_hash");
      const tokenType = params.get("type") ?? hashParams.get("type");
      const code = params.get("code");
      try {
        // A token hash must be verified specifically as a password recovery OTP.
        // Other OTP types (signup, magic link, invite) cannot authorize this form.
        if (tokenHash) {
          if (tokenType !== "recovery") {
            if (active) setLinkStatus("invalid");
            return;
          }
          const verified = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
          if (!active) return;
          if (verified.error || !verified.data.user) {
            setLinkStatus("invalid");
            return;
          }
          const identity = await supabase.auth.getUser();
          if (!active) return;
          if (identity.error || identity.data.user?.id !== verified.data.user.id) {
            setLinkStatus("invalid");
            return;
          }
          window.history.replaceState(window.history.state, "", window.location.pathname);
          setLinkStatus("ready");
          return;
        }
        if (!code) {
          // A normal logged-in session must never authorize recovery on its own.
          if (active) setLinkStatus(previous => previous === "ready" ? previous : "invalid");
          return;
        }
        // PKCE codes can also come from signup, magic-link or OAuth. A valid
        // exchange + getUser is NOT proof of password-recovery intent.
        // Only Supabase's PASSWORD_RECOVERY auth event can authorize this path.
        const exchanged = await supabase.auth.exchangeCodeForSession(code);
        if (!active) return;
        if (exchanged.error || !exchanged.data.user) {
          setLinkStatus(previous => previous === "ready" ? previous : "invalid");
          return;
        }
        const identity = await supabase.auth.getUser();
        if (!active) return;
        if (identity.error || identity.data.user?.id !== exchanged.data.user.id) {
          setLinkStatus(previous => previous === "ready" ? previous : "invalid");
          return;
        }
        // Do not turn ready here. PASSWORD_RECOVERY must have been observed;
        // a plain SIGNED_IN event never unlocks password mutation.
        setLinkStatus(previous => previous === "ready" ? previous : "invalid");
      } catch {
        if (active) setLinkStatus(previous => previous === "ready" ? previous : "invalid");
      }
    })();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMsg("");
    if (linkStatus !== "ready") {
      setMsg("El enlace de recuperación es inválido o ha expirado. Solicita uno nuevo desde Iniciar sesión.");
      return;
    }
    if (password.length < 8) {
      setMsg("Usa una contraseña de al menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setMsg("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setMsg("No fue posible guardar la nueva contraseña. Solicita un enlace nuevo si este expiró.");
        return;
      }
      setPassword("");
      setConfirm("");
      router.replace("/inicio");
      router.refresh();
    } catch {
      setMsg("No fue posible completar la recuperación. Verifica tu conexión e inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <LocalizedContent><main className="wrap">
      <div className="card" style={{ maxWidth: 480, margin: "70px auto" }}>
        <span className="pill">SEGURIDAD</span>
        <h1>Nueva contraseña</h1>
        {linkStatus === "checking" && <p role="status">Verificando el enlace de recuperación…</p>}
        {linkStatus === "invalid" && (
          <p role="alert">El enlace es inválido o ha expirado. Solicita uno nuevo desde Iniciar sesión.</p>
        )}
        {linkStatus === "ready" && (
          <form onSubmit={submit} className="grid" aria-busy={busy}>
            <label htmlFor="new-password">Nueva contraseña</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={8}
              value={password} onChange={event => setPassword(event.target.value)} required disabled={busy} />
            <label htmlFor="confirm-password">Confirmar contraseña</label>
            <input id="confirm-password" type="password" autoComplete="new-password" minLength={8}
              value={confirm} onChange={event => setConfirm(event.target.value)} required disabled={busy} />
            <button className="btn" type="submit" disabled={busy}>{busy ? "Guardando..." : "Guardar contraseña"}</button>
          </form>
        )}
        {msg && <p className="muted" role="status" aria-live="polite">{msg}</p>}
        <Link className="btn secondary" href="/login">Volver a iniciar sesión</Link>
      </div>
    </main></LocalizedContent>
  );
}
