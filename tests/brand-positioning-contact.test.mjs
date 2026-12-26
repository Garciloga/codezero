import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {supportContact} from '../lib/support-contact.mjs';

function source(path) {
  return readFileSync(new URL("../" + path, import.meta.url), "utf8");
}

test("el posicionamiento Workforce Development figura en las descripciones institucionales", () => {
  for (const path of [
    "app/about/page.tsx",
    "app/(public)/companies/page.tsx",
    "app/layout.tsx",
  ]) {
    assert.match(source(path), /Workforce Development &(?:amp;)? Skills Intelligence Suite/, path);
  }
  // The home page broadened its line to the whole workforce suite on 2026-12-04.
  assert.match(source("app/(public)/page.tsx"), /Workforce Management &amp; Skills Intelligence Suite/);
});

test("Contacto publica únicamente canales institucionales", () => {
  const contact = source("app/(public)/contact/page.tsx");
  assert.match(contact, /supportContact\(\)/);
  assert.equal(supportContact({}).email, 'codesceroofficial@gmail.com');
  assert.equal(supportContact({}).whatsappHref, 'https://wa.me/525533881002');
  assert.match(contact, /href="\/help\/tickets"/);
  assert.match(contact, /necesitas iniciar sesión/);
  assert.doesNotMatch(contact, /Isaac|L[oó]pez Garc[ií]a|Alias p[uú]blico|Responsable:|Persona f[ií]sica|href="tel:/i);
});
