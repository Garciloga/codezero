/**
 * Sincroniza el remitente SMTP y las plantillas de Auth en Supabase alojado.
 *
 * Ejemplos:
 *   node scripts/garciloga-auth-email.mjs --target qa --check
 *   SUPABASE_ACCESS_TOKEN=... RESEND_API_KEY=... node scripts/garciloga-auth-email.mjs --target qa --apply
 *
 * Nunca guarda, imprime ni transmite secretos excepto a los endpoints de
 * Supabase autenticados mediante HTTPS. No modifica usuarios ni Zoho Mail.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export const PROJECTS = Object.freeze({
  qa: "lfbviwinvgcydgcpfezp",
  production: "kwfzhpapvpdatdfwhouf",
});
export const FROM = "acceso@garciloga.com";
export const TEMPLATE_FILES = Object.freeze({
  invite: "invite_hosted.html",
  confirmation: "confirmation.html",
  recovery: "recovery.html",
  magic_link: "magic_link.html",
  email_change: "email_change.html",
  reauthentication: "reauthentication.html",
});
export const SUBJECTS = Object.freeze({
  invite: "Garciloga | Te invitamos a formar parte",
  confirmation: "Garciloga | Confirma tu correo",
  recovery: "Garciloga | Restablece tu contraseña",
  magic_link: "Garciloga | Tu acceso seguro",
  email_change: "Garciloga | Confirma tu nuevo correo",
  reauthentication: "Garciloga | Tu código de verificación",
});
export const ALLOWED_MAILBOXES = Object.freeze([
  FROM, "soporte@garciloga.com", "contacto@garciloga.com",
  "facturacion@garciloga.com", "notificaciones@garciloga.com",
]);
const URL_PREFIX = "https://api.supabase.com/v1/projects/";

function template(key) {
  return readFileSync(new URL("../supabase/templates/" + TEMPLATE_FILES[key], import.meta.url), "utf8");
}

export function validateTemplates() {
  if (new Set(ALLOWED_MAILBOXES).size !== 5) throw new Error("Se esperan exactamente cinco direcciones.");
  for (const [type, file] of Object.entries(TEMPLATE_FILES)) {
    const html = template(type);
    if (!html.startsWith("<!DOCTYPE html>") || !html.includes("Garciloga")) {
      throw new Error("Plantilla inválida: " + file);
    }
    if (/supabase.com|CodeZero|correo de prueba/i.test(html)) {
      throw new Error("Plantilla con identidad no autorizada: " + file);
    }
    const variable = type === "reauthentication" ? "{{ .Token }}" : "{{ .ConfirmationURL }}";
    if (!html.includes(variable)) throw new Error("Falta variable segura en " + file);
    if (/<script\b|<form\b|<input\b/i.test(html)) throw new Error("HTML no permitido en " + file);
  }
}

export function brandedTemplatePatch() {
  validateTemplates();
  const patch = {};
  for (const name of Object.keys(TEMPLATE_FILES)) {
    patch["mailer_subjects_" + name] = SUBJECTS[name];
    patch["mailer_templates_" + name + "_content"] = template(name);
  }
  return patch;
}

export function smtpAndTemplatesPatch(secret) {
  if (typeof secret !== "string" || !secret.trim()) throw new Error("Falta RESEND_API_KEY");
  return {
    ...brandedTemplatePatch(),
    smtp_admin_email: FROM,
    smtp_host: "smtp.resend.com",
    smtp_port: "465",
    smtp_user: "resend",
    smtp_pass: secret,
    smtp_sender_name: "Garciloga",
    external_email_enabled: true,
  };
}

function args() {
  const argv = process.argv.slice(2);
  const value = (flag) => argv[argv.indexOf(flag) + 1];
  const target = argv.includes("--target") ? value("--target") : null;
  const mode = argv.includes("--apply") ? "apply" : "check";
  if (!Object.hasOwn(PROJECTS, target)) throw new Error("Usa --target qa o --target production.");
  if (argv.includes("--apply") && argv.includes("--check")) throw new Error("Elige un único modo.");
  return { target, mode };
}

async function authorized(url, method, token, payload) {
  const resp = await fetch(url, {
    method,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    signal: AbortSignal.timeout(20000),
  });
  // Nunca imprimimos el cuerpo, porque puede incluir detalles sensibles de Auth.
  if (!resp.ok) throw new Error("Management API " + method + " falló (HTTP " + resp.status + ")");
  return resp.json();
}

export async function applyHostedConfig(target, { token, resendKey, productionApproved } = {}) {
  if (!Object.hasOwn(PROJECTS, target)) throw new Error("Proyecto no permitido.");
  if (!token || !resendKey) throw new Error("Se requieren SUPABASE_ACCESS_TOKEN y RESEND_API_KEY.");
  if (target === "production" && productionApproved !== "yes") {
    throw new Error("Producción bloqueada: faltan evidencia E2E y autorización de liberación.");
  }
  const url = URL_PREFIX + PROJECTS[target] + "/config/auth";
  const current = await authorized(url, "GET", token);
  if (typeof current !== "object" || !current) throw new Error("Respuesta inválida de Auth.");
  const patch = smtpAndTemplatesPatch(resendKey);
  await authorized(url, "PATCH", token, patch);
  const after = await authorized(url, "GET", token);
  const keys = Object.keys(patch).filter((key) => key !== "smtp_pass");
  const different = keys.filter((key) => String(after[key]) !== String(patch[key]));
  if (different.length) throw new Error("Verificación parcial: " + different.join(", "));
  return { target, projectRef: PROJECTS[target], templates: Object.keys(TEMPLATE_FILES).length, verified: true };
}

async function main() {
  const { target, mode } = args();
  validateTemplates();
  if (mode === "check") {
    console.log("CHECK OK: " + Object.keys(TEMPLATE_FILES).length +
      " plantillas, remitente " + FROM + ", cinco direcciones permitidas. Sin cambios remotos.");
    return;
  }
  const outcome = await applyHostedConfig(target, {
    token: process.env.SUPABASE_ACCESS_TOKEN,
    resendKey: process.env.RESEND_API_KEY,
    productionApproved: process.env.GARCILOGA_EMAIL_PRODUCTION_E2E_APPROVED,
  });
  console.log("Auth email actualizado y verificado en " + outcome.target +
    " (" + outcome.projectRef + "). Plantillas: " + outcome.templates +
    ". Ejecutar E2E de entrega y acceso por correo antes de liberar.");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch((err) => {
    console.error("Error: " + err.message);
    process.exitCode = 1;
  });
}
