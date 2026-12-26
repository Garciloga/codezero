"use client";
import LocalizedContent from "../components/localization/client";
import BrandLogo from "../components/brand-logo";
import "../(public)/login/login-orbit-x.css";

import { FormEvent, useState } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { useRouter } from "next/navigation";
import { Button, PasswordField } from "../ui";

export default function ResetPasswordPage() {
  const supabase = createBrowserSupabase();
  const router = useRouter();
  const [password,setPassword]=useState("");
  const [confirm,setConfirm]=useState("");
  const [msg,setMsg]=useState("");
  const [errors,setErrors]=useState<{password?:string;confirm?:string}>({});
  const [busy,setBusy]=useState(false);

  async function submit(e:FormEvent) {
    e.preventDefault();
    setMsg("");
    const next: {password?:string;confirm?:string} = {};
    if (password.length < 8) next.password = "Usa una contraseña de al menos 8 caracteres.";
    else if (password !== confirm) next.confirm = "Las contraseñas no coinciden.";
    setErrors(next);
    if (next.password || next.confirm) { document.getElementById(next.password ? "new_password" : "confirm_new_password")?.focus(); return; }

    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);

    if (error) {
      setMsg("El enlace puede haber expirado. Solicita uno nuevo desde Iniciar sesión.");
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <LocalizedContent><main className="access-page">
      <div className="access-card">
        <p className="access-brand" role="img" aria-label="Garciloga"><BrandLogo /></p>
        <p className="access-eyebrow">SEGURIDAD</p>
        <h1>Nueva contraseña</h1>
        <form onSubmit={submit} className="access-form" noValidate aria-busy={busy}>
          <PasswordField id="new_password" name="password" label="Nueva contraseña" autoComplete="new-password" value={password} onChange={value => { setPassword(value); setErrors({}); }} isDisabled={busy} error={errors.password}
            rules={[{ label: "Al menos 8 caracteres", test: value => value.length >= 8 }]} />
          <PasswordField id="confirm_new_password" name="confirm_password" label="Confirmar contraseña" autoComplete="new-password" value={confirm} onChange={value => { setConfirm(value); setErrors({}); }} isDisabled={busy} error={errors.confirm} />
          <Button type="submit" size="lg" block loading={busy} loadingText="Guardando...">Guardar contraseña</Button>
        </form>
        {msg && <p className="access-message" role="status" aria-live="polite">{msg}</p>}
        <p className="access-legal"><Button href="/login" variant="ghost">Volver a iniciar sesión</Button></p>
      </div>
    </main></LocalizedContent>
  );
}
