import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const casePage = readFileSync(new URL("../app/screening/[caseId]/page.tsx", import.meta.url), "utf8");
const dictionary = readFileSync(new URL("../lib/people-intelligence/i18n.ts", import.meta.url), "utf8");
const guide = readFileSync(new URL("../lib/usage-guides/admin.ts", import.meta.url), "utf8");

test("Screening official links use only verified public entry points", () => {
  const urls = [
    "https://www.gob.mx/curp/",
    "https://serviciosdigitales.imss.gob.mx/semanascotizadas-web/",
    "https://siurp.sep.gob.mx/mvc/cedulaElectronica",
    "https://www.google.com/maps",
  ];
  for (const url of urls) assert.ok(casePage.includes('href="' + url + '"'), "missing " + url);
  assert.ok(!casePage.includes("google.com/maps/search/?api=1&query="), "Do not infer or transmit addresses from free-text evidence");
});

test("Only consented, non-redacted candidate cases show official resources", () => {
  assert.ok(casePage.includes('c.consent_state === "granted" && !c.redacted_at'));
  assert.ok(casePage.includes('rel="noopener noreferrer" referrerPolicy="no-referrer"'));
  assert.match(casePage,/Garciloga no consulta ni verifica datos automáticamente/);
  assert.match(casePage,/visualizarla en un mapa no demuestra residencia/);
});

test("Source labels have multilingual copy and Nara guidance", () => {
  for (const label of ["Fuentes oficiales de consulta","Consultar CURP","Cédula profesional SEP","Google Maps (búsqueda manual)"]) {
    assert.ok(dictionary.includes(JSON.stringify(label) + ":"), label);
  }
  assert.match(guide,/¿Dónde consulto CURP, IMSS, cédula profesional y Maps para un screening\?/);
});
