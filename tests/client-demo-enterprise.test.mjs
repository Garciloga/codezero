import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("enterprise experience is part of the existing signed, expiring private demo journey", () => {
  const page = read("app/(public)/demo/cliente/[id]/[signature]/page.tsx");
  const shell = read("app/components/client-demo-experience.tsx");
  assert.match(page, /validateClientDemoLink\(id, signature\)/);
  assert.match(page, /claim_client_demo_visit/);
  assert.match(page, /<ClientDemoExperience/);
  assert.match(shell, /<ClientDemoEnterprise\/>/);
  assert.match(shell, /useState<Section>\("liderazgo"\)/);
  assert.match(shell, /section==="inicio"/);
  assert.match(shell, /section==="planes"/);
});

test("PRISMA enterprise scenario has coherent fake people, perspectives and modules", () => {
  const source = read("app/components/client-demo-enterprise.tsx");
  assert.match(source, /PRISMA TECHNOLOGIES/);
  assert.match(source, /groups\.flatMap/);
  assert.match(source, /team \* 8 \+ index/);
  for (const token of ["Customer Success A","Customer Success B","Cuentas comerciales","Soporte especializado","Producto y datos","Operaciones"]) assert.ok(source.includes(token),token);
  for (const token of ["organigrama","equipo","competencias","decisiones","evolucion","estrategia","acciones","reporte"]) assert.ok(source.includes(token),token);
  for (const token of ["leader","employee","admin"]) assert.ok(source.includes(token),token);
  assert.match(source, /Array\.from\(\{ length: 12 \}/);
  assert.match(source, /skillAt\(person, index, month\)/);
  assert.match(source, /visiblePeople\.map/);
});

test("demo operations remain local with no network, payment or production mutations", () => {
  const source = read("app/components/client-demo-enterprise.tsx");
  assert.doesNotMatch(source, /\bfetch\s*\(|\bsupabase\b|\bstripe\b|axios\.|XMLHttpRequest|sendBeacon/i);
  assert.match(source, /setAssignments\(/);
  assert.match(source, /setAssignments\(\[\]\)/);
  assert.match(source, /perspective === "employee"/);
  assert.match(source, /sin escritura/i);
});

test("responsive enterprise component includes compact and large screen treatments", () => {
  const css = read("app/components/client-demo-enterprise.module.css");
  assert.match(css, /@media\(max-width:740px\)/);
  assert.match(css, /@media\(max-width:1100px\)/);
  assert.match(css, /var\(--surface\)/);
  assert.match(css, /var\(--text\)/);
  assert.match(css, /:focus-visible/);
});
