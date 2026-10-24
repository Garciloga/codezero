import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import { createScenario, activePeople, deactivatePerson, assignCourse, moveOpportunity, createTicket, billingPreview, addPendingPerson, sendPendingInvitations, parseRosterCsv, importRosterCsv, activateInvitedPerson, STAGES } from "../public/recorrido/model.mjs";

const initial = createScenario();
test("escenario de 7 empleados sin mutar el inicial", () => {
  assert.equal(activePeople(initial).length, 7);
  const next = deactivatePerson(initial, "p7", "Renuncia voluntaria");
  assert.equal(activePeople(next).length, 6);
  assert.equal(activePeople(initial).length, 7);
  assert.equal(next.people.find(p => p.id === "p7").reason, "Renuncia voluntaria");
  assert.strictEqual(deactivatePerson(next, "p7", "Despido"), next);
  assert.throws(() => deactivatePerson(initial, "p7", "Otro"), RangeError);
  assert.throws(() => deactivatePerson(initial, "unknown", "Despido"), RangeError);
});
test("curso asignable una sola vez y solo a persona activa", () => {
  const a = assignCourse(initial, "p2", "c2");
  assert.deepEqual(a.people.find(p => p.id === "p2").courses, ["c2"]);
  assert.strictEqual(assignCourse(a, "p2", "c2"), a);
  assert.throws(() => assignCourse(a, "p2", "missing"), RangeError);
  assert.throws(() => assignCourse(deactivatePerson(a, "p2", "Despido"), "p2", "c1"), RangeError);
});
test("CRM mueve etapas una por una y se detiene en Ganado", () => {
  let s = initial;
  for (let i = 0; i < 3; i++) s = moveOpportunity(s, "d2");
  assert.equal(s.deals.find(d => d.id === "d2").stage, STAGES.at(-1));
  assert.strictEqual(moveOpportunity(s, "d2"), s);
  assert.throws(() => moveOpportunity(s, "not-a-deal"), RangeError);
});
test("simulación financiera recalcula asientos + IVA sin red ni cargo", () => {
  assert.deepEqual(billingPreview(initial, 100), { seats: 7, unitPrice: 100, base: 700, tax: 112, total: 812 });
  assert.deepEqual(billingPreview(deactivatePerson(initial, "p1", "Fin de contrato"), 100), { seats: 6, unitPrice: 100, base: 600, tax: 96, total: 696 });
  for (const value of [-1, 5.5, NaN, 9999999]) assert.throws(() => billingPreview(initial, value), RangeError);
});
test("ticket simulado normaliza texto y rechaza entradas inválidas", () => {
  const next = createTicket(initial, "  Cómo   acceder a mi curso  ");
  assert.equal(next.tickets.at(-1).title, "Cómo acceder a mi curso");
  assert.equal(initial.tickets.length, 1);
  assert.throws(() => createTicket(initial, "x"), RangeError);
  assert.throws(() => createTicket(initial, "x".repeat(101)), RangeError);
});
test("recorrido solo cliente: módulos reales aislados por datos ficticios", () => {
  const html = readFileSync(new URL("../public/recorrido/index.html", import.meta.url), "utf8");
  const code = readFileSync(new URL("../public/recorrido/app.mjs", import.meta.url), "utf8");
  const model = readFileSync(new URL("../public/recorrido/model.mjs", import.meta.url), "utf8");
  const css = readFileSync(new URL("../public/recorrido/styles.css", import.meta.url), "utf8");
  assert.match(html, /name="robots" content="noindex,nofollow"/);
  assert.match(html, /DEMO · Datos ficticios/);
  assert.match(html, /name="viewport"/);
  assert.match(html, /aria-live="polite"/);
  // Vercel cleanUrls también publica /recorrido sin barra final.
  const cssHref = html.match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  const jsSrc = html.match(/<script type="module" src="([^"]+)"/)?.[1];
  assert.equal(cssHref, "/recorrido/styles.css");
  assert.equal(jsSrc, "/recorrido/app.mjs");
  for (const canonicalUrl of [
    "https://garciloga.example/recorrido",
    "https://garciloga.example/recorrido/",
    "https://garciloga.example/recorrido/index.html"
  ]) {
    assert.equal(new URL(cssHref, canonicalUrl).pathname, "/recorrido/styles.css");
    assert.equal(new URL(jsSrc, canonicalUrl).pathname, "/recorrido/app.mjs");
  }
  for (const route of ["inicio", "academia", "equipos", "crm", "finanzas", "soporte"]) assert.match(html, new RegExp('data-route="' + route + '"'));
  for (const body of [html, code, model, css]) {
    assert.doesNotMatch(body, /https?:\/\/|\bfetch\s*\(|\bXMLHttpRequest\b|\bsendBeacon\s*\(|\bWebSocket\b|localStorage|sessionStorage|document\.cookie|\bStripe\s*\(|createClient\s*\(/i);
  }
  assert.match(code, /textContent\s*=/);
  assert.match(code, /escapeHTML/);
  const ec = readFileSync(new URL("../public/experience-center/index.html", import.meta.url), "utf8");
  assert.match(ec, /\/recorrido\/index\.html/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /max-width\s*:\s*760px/);
  assert.match(html, /id="content" tabindex="-1"/);
  assert.match(html, /class="demo-back-mobile"/);
  assert.match(css, /\.demo-back-mobile\{display:inline-flex/);
  assert.match(code, /state\.people\.filter\(canViewPerson\)/);
  assert.match(code, /history\.pushState/);
  assert.match(code, /window\.addEventListener\("popstate"/);
  const home = readFileSync(new URL("../app/(public)/page.tsx", import.meta.url), "utf8");
  assert.match(home, /href="\/recorrido\/index\.html"/);
  assert.match(home, /href="\/experience-center\/index\.html"/);
});

test("altas ficticias permanecen pendientes y no se facturan antes de activarse", () => {
  const added = addPendingPerson(initial, "  Paula Demo  ", "Customer Success");
  assert.equal(added.people.length, 8);
  assert.equal(added.people.at(-1).status, "Pendiente");
  assert.equal(activePeople(added).length, 7);
  assert.deepEqual(billingPreview(added, 100), billingPreview(initial, 100));
  const invited = sendPendingInvitations(added);
  assert.equal(invited.people.at(-1).status, "Invitado (demo)");
  assert.equal(activePeople(invited).length, 7);
  assert.strictEqual(sendPendingInvitations(invited), invited);
  assert.throws(() => addPendingPerson(added, "Paula Demo", "Customer Success"), RangeError);
  assert.throws(() => addPendingPerson(initial, "P", "Customer Success"), RangeError);
  assert.throws(() => addPendingPerson(initial, "Otra Persona", "Otro"), RangeError);
});

test("importación CSV: nombres ficticios, comillas, límites e integración atómica", () => {
  const csv = '\uFEFFnombre,equipo\r\n"Paula, Demo","Customer Success"\r\n"Otra ""Ficticia""","Comercial"\r\n';
  const rows = parseRosterCsv(csv);
  assert.equal(rows[0].name, "Paula, Demo");
  assert.equal(rows[1].name, 'Otra "Ficticia"');
  const result = importRosterCsv(initial, csv);
  assert.equal(result.imported, 2);
  assert.equal(result.state.people.length, 9);
  assert.equal(activePeople(result.state).length, 7);
  assert.equal(initial.people.length, 7);
  assert.equal(result.state.people.at(-1).status, "Pendiente");
  assert.throws(() => importRosterCsv(initial, 'nombre,equipo\nPersona,Otro'), RangeError);
  assert.throws(() => importRosterCsv(initial, 'nombre,equipo\nPaula,Comercial\nPaula,Operaciones'), RangeError);
  assert.throws(() => parseRosterCsv('nombre,equipo\n=2+2,Comercial'), RangeError);
  assert.throws(() => parseRosterCsv('nombre,equipo\n"Sin cerrar,Comercial'), RangeError);
  assert.throws(() => parseRosterCsv('nombres,equipos\nPaula,Comercial'), RangeError);
  assert.throws(() => parseRosterCsv('nombre,equipo\n' + 'Persona,Comercial\n'.repeat(101)), RangeError);
  assert.throws(() => parseRosterCsv('x'.repeat(40001)), RangeError);
});

test("activación simulada requiere invitación previa y actualiza asientos únicamente entonces", () => {
  const start = addPendingPerson(initial, "Carla Ficticia", "Comercial");
  const id = start.people.at(-1).id;
  assert.equal(billingPreview(start, 100).seats, 7);
  assert.throws(() => activateInvitedPerson(start, id), RangeError);
  assert.throws(() => activateInvitedPerson(start, "no-existe"), RangeError);
  assert.throws(() => activateInvitedPerson(start, "p1"), RangeError);
  const invited = sendPendingInvitations(start);
  assert.equal(billingPreview(invited, 100).total, 812);
  const activated = activateInvitedPerson(invited, id);
  assert.equal(activePeople(activated).length, 8);
  assert.equal(billingPreview(activated, 100).total, 928);
  assert.equal(billingPreview(invited, 100).total, 812);
  assert.equal(activated.people.at(-1).role, "Colaborador (demo)");
  assert.strictEqual(activateInvitedPerson(activated, id), activated);
  assert.equal(activated.history.at(-1).type, "activación-demo");
  const offboarded = deactivatePerson(activated, id, "Renuncia voluntaria");
  assert.equal(offboarded.people.at(-1).status, "Baja simulada");
  assert.equal(offboarded.people.at(-1).reason, "Renuncia voluntaria");
  assert.equal(billingPreview(offboarded, 100).total, 812);
  assert.equal(activated.people.at(-1).status, "Activo (demo)");
  assert.throws(() => activateInvitedPerson(offboarded, id), RangeError);
});

test("invitaciones por equipo no modifican otras áreas", () => {
  const a = addPendingPerson(initial, "Invitada Comercial", "Comercial");
  const b = addPendingPerson(a, "Invitada CS", "Customer Success");
  const scoped = sendPendingInvitations(b, "Customer Success");
  assert.equal(scoped.people.find(p => p.name === "Invitada CS").status, "Invitado (demo)");
  assert.equal(scoped.people.find(p => p.name === "Invitada Comercial").status, "Pendiente");
  assert.equal(scoped.history.at(-1).total, 1);
  assert.equal(scoped.history.at(-1).team, "Customer Success");
  assert.throws(() => sendPendingInvitations(b, "Equipo desconocido"), RangeError);
  const all = sendPendingInvitations(scoped);
  assert.equal(all.people.find(p => p.name === "Invitada Comercial").status, "Invitado (demo)");
  assert.equal(activePeople(all).length, 7);
});

test("nombres Unicode equivalentes no generan duplicados ni direcciones invisibles", () => {
  const one = addPendingPerson(initial, "José Demo", "Comercial");
  assert.throws(() => addPendingPerson(one, "Jose\u0301 Demo", "Comercial"), RangeError);
  const normalized = addPendingPerson(initial, "  Jose\u0301   Demo  ", "Comercial");
  assert.equal(normalized.people.at(-1).name, "José Demo");
  assert.throws(() => addPendingPerson(initial, "Cliente\u202E Demo", "Comercial"), RangeError);
  assert.throws(() => addPendingPerson(initial, "Demo\u0000 Persona", "Comercial"), RangeError);
  assert.throws(() => importRosterCsv(initial, "nombre,equipo\nCliente\u202E Demo,Comercial"), RangeError);
  assert.equal(initial.people.length, 7);
});

test("Vercel aísla las rutas visuales sin bloquear el resto del sitio", () => {
  const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));
  assert.equal(config.git.deploymentEnabled, false, "seguir sin autodespliegues");
  const sources = config.headers.map(rule => rule.source);
  assert.deepEqual(sources, ["/recorrido/(.*)", "/experience-center/(.*)"]);
  for (const rule of config.headers) {
    const headers = Object.fromEntries(rule.headers.map(h => [h.key, h.value]));
    assert.match(headers["Content-Security-Policy"], /connect-src 'none'/);
    assert.match(headers["Content-Security-Policy"], /form-action 'none'/);
    assert.match(headers["Content-Security-Policy"], /object-src 'none'/);
    assert.equal(headers["X-Content-Type-Options"], "nosniff");
    assert.equal(headers["Referrer-Policy"], "no-referrer");
    assert.equal(headers["X-Robots-Tag"], "noindex, nofollow");
  }
});
