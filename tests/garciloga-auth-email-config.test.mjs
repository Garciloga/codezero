import test from "node:test";
import assert from "node:assert/strict";
import {
  PROJECTS, FROM, TEMPLATE_FILES, ALLOWED_MAILBOXES,
  brandedTemplatePatch, smtpAndTemplatesPatch, validateTemplates,
} from "../scripts/garciloga-auth-email.mjs";

test("únicamente cinco direcciones de Garciloga", () => {
  assert.equal(ALLOWED_MAILBOXES.length, 5);
  assert.equal(new Set(ALLOWED_MAILBOXES).size, 5);
  for (const email of ALLOWED_MAILBOXES) assert.match(email, /^[a-z]+@garciloga\.com$/);
  assert.equal(FROM, "acceso@garciloga.com");
});

test("proyectos QA y producción no son intercambiables", () => {
  assert.equal(PROJECTS.qa, "lfbviwinvgcydgcpfezp");
  assert.equal(PROJECTS.production, "kwfzhpapvpdatdfwhouf");
  assert.notEqual(PROJECTS.qa, PROJECTS.production);
});

test("plantillas hospedadas emplean Go templates y marca oficial", () => {
  assert.doesNotThrow(validateTemplates);
  const patch = brandedTemplatePatch();
  assert.equal(Object.keys(TEMPLATE_FILES).length, 6);
  assert.equal(Object.keys(patch).length, 12);
  for (const type of Object.keys(TEMPLATE_FILES)) {
    assert.match(patch["mailer_subjects_" + type], /^Garciloga \| /);
    assert.match(patch["mailer_templates_" + type + "_content"], /Garciloga/);
    const token = type === "reauthentication" ? "{{ .Token }}" : "{{ .ConfirmationURL }}";
    assert.ok(patch["mailer_templates_" + type + "_content"].includes(token));
  }
});

test("remitente y SMTP Resend se configuran sin crear buzones extra", () => {
  const patch = smtpAndTemplatesPatch("dummy-secret-never-sent");
  assert.equal(patch.smtp_admin_email, FROM);
  assert.equal(patch.smtp_host, "smtp.resend.com");
  assert.equal(String(patch.smtp_port), "465");
  assert.equal(patch.smtp_user, "resend");
  assert.equal(patch.smtp_sender_name, "Garciloga");
  assert.equal(patch.smtp_pass, "dummy-secret-never-sent");
  assert.equal(patch.external_email_enabled, true);
  assert.throws(() => smtpAndTemplatesPatch(""), /RESEND_API_KEY/);
});

test("no debe incluir campos de seguridad de Auth que no vamos a modificar", () => {
  const patch = smtpAndTemplatesPatch("dummy-secret-never-sent");
  assert.equal(Object.hasOwn(patch, "mailer_autoconfirm"), false);
  assert.equal(Object.hasOwn(patch, "mailer_secure_email_change_enabled"), false);
});
