"use client";
import LocalizedContent from "../../components/localization/client";
import BrandLogo from "../../components/brand-logo";
import publishedPositions from "../../../lib/position-curricula/published.json";


import Link from "next/link";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { createBrowserSupabase } from "../../../lib/supabase";
import { registrationDetails, validRegistrationAge } from "../../../lib/registration-details";
import { useLanguage } from "../../components/localization/provider";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, TextField, PasswordField, Select, Checkbox } from "../../ui";

type Field = "full_name" | "age" | "email" | "password" | "confirm_password" | "eligibility" | "legal";
function LoginForm() {
  const { locale } = useLanguage();
  const searchParams = useSearchParams();
  const supabase = createBrowserSupabase();
  const router = useRouter();
  const requestedMode = searchParams.get("modo");
  const talentOnly = searchParams.get("next")==="/talent/on-demand/portal";
  const candidateConsent = /^\/talent\/on-demand\/consentimiento\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??"");
  const candidateEvaluation = /^\/talent\/on-demand\/evaluacion\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??"");
  const privateTalentInvitation = candidateConsent||candidateEvaluation;
  const freeOrganizationInvitation = /^\/organizations\/free\/join\?id=[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(searchParams.get("next")??"");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [age, setAge] = useState("");
  const [mode, setMode] = useState<"login" | "signup">(requestedMode === "registro" ? "signup" : "login");
  const [msg, setMsg] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [busy, setBusy] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [eligibilityConfirmed, setEligibilityConfirmed] = useState(false);
  const [legalAccepted, setLegalAccepted] = useState(false);
  const requestedPosition=searchParams.get("position");
  const [position, setPosition] = useState(()=>publishedPositions.some(p=>p.key===requestedPosition)?requestedPosition!:publishedPositions[0].key);
  useEffect(()=>{if(publishedPositions.some(p=>p.key===requestedPosition))setPosition(requestedPosition!);},[requestedPosition]);

  function changeMode(next: "login" | "signup") {
    setMode(next); setMsg(""); setErrors({}); setConfirmationEmail(null);
  }
  useEffect(() => {
    setMode(requestedMode === "registro" ? "signup" : "login");
    setMsg(""); setErrors({}); setConfirmationEmail(null);
  }, [requestedMode]);

  function clearError(field: Field) { setErrors(previous => ({ ...previous, [field]: undefined })); }
  function checkError(field: Field) {
    return errors[field] ? <p className="gui-error" id={field + "-error"}>{errors[field]}</p> : null;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMsg("");
    const nextErrors: Partial<Record<Field, string>> = {};
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Escribe un correo válido, como nombre@ejemplo.com.";
    // This is validation copy, not a credential. Reviewed false positive for Secret Keyword.
    if (password.length < 8) nextErrors.password = "Escribe una contraseña de al menos 8 caracteres."; // pragma: allowlist secret
    if (mode === "signup") {
      if (password !== confirmPassword) nextErrors.confirm_password = "Las contraseñas no coinciden.";
      if (fullName.trim().length < 2 || fullName.trim().length > 100) nextErrors.full_name = "Escribe tu nombre, entre 2 y 100 caracteres.";
      if (!validRegistrationAge(age)) nextErrors.age = "Escribe tu edad en años completos o deja el campo vacío.";
      if (!eligibilityConfirmed) nextErrors.eligibility = "Confirma que eres mayor de 18 años o que tienes autorización de tu madre, padre o tutor.";
      if (!legalAccepted) nextErrors.legal = "Acepta los Términos y confirma que leíste el Aviso de privacidad.";
    }
    setErrors(nextErrors);
    const fieldOrder: Field[] = mode === "signup" ? ["full_name", "age", "email", "password", "confirm_password", "eligibility", "legal"] : ["email", "password"];
    const firstError = fieldOrder.find(field => nextErrors[field]);
    if (firstError) { event.currentTarget.querySelector<HTMLInputElement>("#" + firstError)?.focus(); return; }
    setBusy(true);
    try {
      if (mode === "login") {
        const form=new FormData();form.set("email",email);form.set("password",password);
        const result = await fetch("/api/auth/login",{method:"POST",body:form,credentials:"same-origin"});
        if (!result.ok) return setMsg("No pudimos iniciar sesión. Revisa tus datos o restablece tu contraseña.");
        // Only fixed internal return destinations are accepted; never redirect to an arbitrary URL.
        if(freeOrganizationInvitation)router.push(searchParams.get("next")!);
        else if(privateTalentInvitation)router.push(searchParams.get("next")!);
        else if(searchParams.get("next")==="/talent/on-demand/portal")router.push("/talent/on-demand/portal");
        else if(searchParams.get("next")==="/talent/planes")router.push("/talent/planes");
        else if(searchParams.get("next")==="/help/tickets")router.push("/help/tickets");
        else if(searchParams.get("next")==="/service-360/portal")router.push("/service-360/portal");
        else if(searchParams.get("next")==="/admin/crm/comunicaciones")router.push("/admin/crm/comunicaciones");
        else if(/^\/talent\/(?:candidate|candidato)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else if(/^\/talento\/invitacion\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else if(/^\/talent\/consentimiento\?token=[A-Za-z0-9_-]{32}$/.test(searchParams.get("next")??""))router.push(searchParams.get("next")!);
        else router.push("/inicio");
        router.refresh(); return;
      }
      const result = await supabase.auth.signUp({
        email, password,
        options: { data: {
          ...registrationDetails(fullName, age),
          locale,
          ...(talentOnly||privateTalentInvitation ? {} : {learning_position_key: position}),
          signup_terms_version: "2026-10-06",
          signup_terms_accepted_at: new Date().toISOString(),
          age_or_guardian_authorization_confirmed: true,
        } },
      });
      if (result.error) return setMsg("No pudimos crear tu cuenta. Revisa tus datos e intenta de nuevo. Si ya tienes cuenta, entra o restablece tu contraseña.");
      if (!result.data.session) {
        setPassword(""); setConfirmPassword(""); setConfirmationEmail(email); return;
      }
      // Save the chosen position now that a session exists; the page still lets them change it.
      if(!talentOnly&&!privateTalentInvitation) { try { const form = new FormData(); form.set("action", "position"); form.set("position", position); await fetch("/api/positions", { method: "POST", body: form, redirect: "manual" }); } catch {} }
      if(freeOrganizationInvitation)router.push(searchParams.get("next")!);
      else if(privateTalentInvitation)router.push(searchParams.get("next")!);
      else if(searchParams.get("next")==="/talent/on-demand/portal")router.push("/talent/on-demand/portal");
      else router.push("/positions?diagnostic=1&position=" + encodeURIComponent(position)); router.refresh();
    } catch {
      setMsg("No pudimos conectar. Intenta de nuevo en unos momentos.");
    } finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!email) { setErrors({ email: "Escribe primero tu correo para enviar el enlace." }); document.getElementById("email")?.focus(); return; }
    setBusy(true); setMsg("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      setMsg(error ? "No pudimos enviar el correo de recuperación." : "Te enviamos un enlace para restablecer tu contraseña.");
    } catch { setMsg("No pudimos conectar. Intenta de nuevo en unos momentos."); }
    finally { setBusy(false); }
  }

  const positionOptions = publishedPositions.map(p => ({ id: p.key, label: p.title }));
  return <LocalizedContent><main className="access-page">
    <div className="access-card public-login-orbit">
      <p className="access-brand" role="img" aria-label="Garciloga"><BrandLogo /></p>
      {confirmationEmail ? <section aria-labelledby="confirmation-title" className="access-confirm">
        <h1 id="confirmation-title">Revisa tu correo</h1>
        <p role="status">Revisa <b>{confirmationEmail}</b> y sigue las instrucciones de confirmación para continuar.</p>
        <p className="access-muted">Si no ves el mensaje, revisa la carpeta de spam. Después vuelve para iniciar sesión.</p>
        <Button variant="secondary" block onClick={() => changeMode("login")}>Volver a Entrar</Button>
      </section> : <>
        <div className="gui-segmented access-tabs" role="tablist" aria-label="Acceso a Garciloga">
          {(["login", "signup"] as const).map(tab => <button key={tab} id={tab + "-tab"} type="button" role="tab"
            aria-selected={mode === tab} aria-controls="account-panel" tabIndex={mode === tab ? 0 : -1}
            className="gui-segment-btn" data-selected={mode === tab || undefined} disabled={busy} onClick={() => changeMode(tab)}
            onKeyDown={event => {
              if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === "Home" ? "login" : event.key === "End" ? "signup" : mode === "login" ? "signup" : "login";
              changeMode(next);
              event.currentTarget.parentElement?.querySelector<HTMLButtonElement>("#" + next + "-tab")?.focus();
            }}>{tab === "login" ? "Entrar" : "Crear cuenta"}</button>)}
        </div>
        <div id="account-panel" role="tabpanel" aria-labelledby={mode + "-tab"}>
          <p className="access-eyebrow">{talentOnly ? "GARCILOGA TALENT · EMPRESAS" : mode === "login" ? "BIENVENIDO DE NUEVO" : "EMPIEZA TU DESARROLLO"}</p>
          <h1>{mode === "login" ? "Iniciar sesión" : "Crea tu cuenta"}</h1>
          <p className="access-muted">{talentOnly ? "Tu cuenta empresarial es gratuita y se usa para solicitar Talent o HeadHunting sin adquirir una suscripción de Garciloga." : mode === "login" ? "Continúa tu ruta de aprendizaje en Garciloga." : "Únete y desarrolla tus habilidades con aprendizaje y práctica profesional."}</p>

          <form onSubmit={submit} className="access-form" noValidate aria-busy={busy}>
            {mode === "signup" && <>
              <TextField id="full_name" name="full_name" label="Nombre" autoComplete="name" value={fullName} onChange={value => { setFullName(value); clearError("full_name"); }} minLength={2} maxLength={100} isDisabled={busy} error={errors.full_name} />
              {!talentOnly&&!privateTalentInvitation&&<Select name="learning_position_key" label="Puesto con el que quieres empezar" options={positionOptions} value={position} onChange={setPosition} isDisabled={busy} hint="Empiezas con su diagnóstico inicial. Puedes cambiar de puesto cuando quieras; ninguna ruta se bloquea." />}
              <TextField id="age" name="age" label="Edad en años" mark="optional" inputMode="numeric" value={age} onChange={value => { setAge(value); clearError("age"); }} isDisabled={busy} error={errors.age} hint="Es un dato de registro. La autorización se confirma abajo." />
            </>}
            <TextField id="email" name="email" type="email" label="Correo" placeholder="tu@email.com" autoComplete="email" value={email} onChange={value => { setEmail(value); clearError("email"); }} isDisabled={busy} error={errors.email} />
            <PasswordField id="password" name="password" label="Contraseña" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={value => { setPassword(value); clearError("password"); }} isDisabled={busy} error={errors.password}
              rules={mode === "signup" ? [{ label: "Al menos 8 caracteres", test: value => value.length >= 8 }] : undefined} />
            {mode === "login" && <p className="access-forgot-row"><button type="button" className="access-forgot" disabled={busy} onClick={resetPassword}>Olvidé mi contraseña</button></p>}
            {mode === "signup" && <PasswordField id="confirm_password" name="confirm_password" label="Confirmar contraseña" autoComplete="new-password" value={confirmPassword} onChange={value => { setConfirmPassword(value); clearError("confirm_password"); }} isDisabled={busy} error={errors.confirm_password} />}
            {mode === "signup" && <div className="access-checks">
              <div><Checkbox id="eligibility" isSelected={eligibilityConfirmed} onChange={value => { setEligibilityConfirmed(value); clearError("eligibility"); }} isDisabled={busy} isInvalid={!!errors.eligibility}>
                Soy mayor de 18 años o cuento con autorización de mi madre, padre o tutor legal para usar Garciloga.</Checkbox>{checkError("eligibility")}</div>
              <div><Checkbox id="legal" isSelected={legalAccepted} onChange={value => { setLegalAccepted(value); clearError("legal"); }} isDisabled={busy} isInvalid={!!errors.legal}>
                <span>Acepto los <Link prefetch={false} href="/terms">Términos</Link> y confirmo que leí el <Link prefetch={false} href="/privacy">Aviso de privacidad</Link>.</span></Checkbox>{checkError("legal")}</div>
            </div>}
            <Button type="submit" size="lg" block loading={busy} loadingText="Procesando...">{mode === "login" ? "Entrar" : "Crear cuenta"}</Button>
          </form>
          {msg && <p className="access-message" role="status" aria-live="polite">{msg}</p>}
          <p className="access-legal">Al crear una cuenta aceptas los <Link prefetch={false} href="/terms">Términos</Link> y el <Link prefetch={false} href="/privacy">Aviso de privacidad</Link>.</p>
        </div>
      </>}
    </div>
  </main></LocalizedContent>;
}

export default function Login() {
  return <LocalizedContent><Suspense fallback={<main className="access-page"><p role="status">Preparando acceso…</p></main>}><LoginForm /></Suspense></LocalizedContent>;
}

