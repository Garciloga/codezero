import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

test("recorrido visual: seis módulos funcionales sin backend", async () => {
  const model = readFileSync(new URL("../public/recorrido/model.mjs", import.meta.url), "utf8").replace(/^export /gm, "");
  const app = readFileSync(new URL("../public/recorrido/app.mjs", import.meta.url), "utf8")
    .replace(/^import[^\n]+\n/, "").replace(/^export /gm, "");
  const callbacks = {};
  const elements = {};
  for (const key of ["#content", "#breadcrumb", "#flash", "#tour-prev", "#tour-next", "#tour-progress", "#role-switch", "#assign-to", "#reason-p7", "#price", "#ticket-title", "#invite-name", "#invite-team", "#roster-file"]) {
    elements[key] = { innerHTML: "", textContent: "", value: "", focus() { callbacks.lastFocused = key; }, addEventListener(type, callback) { callbacks[key + ":" + type] = callback; } };
  }
  elements["#role-switch"].value = "Administrador";
  elements["#assign-to"].value = "p2";
  elements["#reason-p7"].value = "Renuncia voluntaria";
  elements["#price"].value = "100";
  elements["#ticket-title"].value = "Necesito ayuda con el curso";

  const nav = ["inicio", "academia", "equipos", "crm", "finanzas", "soporte"].map(route => ({
    dataset: { route }, classList: { toggle() {} }, setAttribute() {}, removeAttribute() {},
  }));
  const location = { hash: "" };
  const history = { pushState(_state, _title, hash) { location.hash = hash; } };
  const document = {
    querySelector(selector) {
      assert.ok(elements[selector], "selector simulado existe: " + selector);
      return elements[selector];
    },
    querySelectorAll(selector) { return selector === ".nav-item" ? nav : []; },
    addEventListener(type, callback) { callbacks[type] = callback; },
  };
  const window = { addEventListener(type, callback) { callbacks["window:" + type] = callback; } };
  const context = createContext({ document, window, location, history, Intl });
  runInContext(model + "\n" + app + "\n" + "globalThis.__demo = { state: () => state, route: () => route, role: () => role, price: () => unitPrice };", context);
  const runtime = context.__demo;

  const click = button => callbacks.click({ target: { closest() { return button; } } });
  const navigate = route => click({ dataset: { route } });
  const action = (type, id) => click({ dataset: { action: type, id } });

  assert.match(elements["#content"].innerHTML, /Tu organización está en movimiento/);
  assert.equal(elements["#tour-progress"].textContent, "Módulo 1 de 6");
  assert.equal(elements["#tour-prev"].disabled, true);
  click({ id: "tour-next", dataset: {} });
  assert.equal(runtime.route(), "academia");
  assert.equal(elements["#tour-progress"].textContent, "Módulo 2 de 6");
  click({ id: "tour-prev", dataset: {} });
  assert.equal(runtime.route(), "inicio");
  assert.equal(elements["#tour-prev"].disabled, true);
  navigate("academia");
  assert.equal(runtime.route(), "academia");
  assert.equal(location.hash, "#academia");
  assert.equal(callbacks.lastFocused, "#content");
  // The keyboard skip link #content may update the URL hash; it must not
  // reset the selected module or any simulated operation.
  location.hash = "#content";
  callbacks["window:hashchange"]();
  assert.equal(runtime.route(), "academia");
  assert.equal(callbacks.lastFocused, "#content");
  location.hash = "#inicio";
  callbacks["window:popstate"]();
  assert.equal(runtime.route(), "inicio");
  navigate("academia");
  action("assign", "c2");
  assert.ok(runtime.state().people.find(p => p.id === "p2").courses.includes("c2"));

  navigate("equipos");
  action("offboard", "p7");
  assert.equal(runtime.state().people.find(p => p.id === "p7").active, false);

  navigate("equipos");
  elements["#invite-name"].value = "Paula Demo";
  elements["#invite-team"].value = "Customer Success";
  callbacks.submit({ target: { id: "invite-form" }, preventDefault() {} });
  assert.equal(runtime.state().people.length, 8);
  assert.equal(runtime.state().people.at(-1).status, "Pendiente");
  action("send-invites");
  assert.equal(runtime.state().people.at(-1).status, "Invitado (demo)");
  assert.equal(runtime.state().people.filter(p => p.active).length, 6);
  navigate("equipos");
  assert.match(elements["#content"].innerHTML, /Simular activación/);
  action("activate-invite", "p8");
  assert.equal(runtime.state().people.find(p => p.id === "p8").active, true);
  assert.equal(runtime.state().people.filter(p => p.active).length, 7);
  navigate("equipos");
  elements["#reason-p8"] = { value: "Renuncia voluntaria" };
  action("offboard", "p8");
  assert.equal(runtime.state().people.find(p => p.id === "p8").status, "Baja simulada");
  assert.equal(runtime.state().people.filter(p => p.active).length, 6);
  assert.match(elements["#content"].innerHTML, /Bajas simuladas/);
  navigate("equipos");
  elements["#roster-file"].files = [{ size: 98, text: async () => 'nombre,equipo\nFicticia 1,Comercial\nFicticia 2,Operaciones' }];
  assert.match(elements["#content"].innerHTML, /id="roster-file"/);
  await callbacks.change({ target: { id: "roster-file", value: "ejemplo.csv", files: elements["#roster-file"].files } });
  assert.equal(runtime.state().people.length, 10);
  assert.equal(runtime.state().people.at(-1).status, "Pendiente");
  assert.equal(runtime.state().people.filter(p => p.active).length, 6);
  assert.match(elements["#flash"].textContent, /Ningún correo enviado/);
  await callbacks.change({ target: { id: "roster-file", value: "error.csv", files: [{ size: 50, text: async () => 'nombre,equipo\nFallida,Otro' }] } });
  assert.equal(runtime.state().people.length, 10);
  assert.match(elements["#flash"].textContent, /Equipo desconocido/);
  let resolveReading;
  const delayed = new Promise(resolve => { resolveReading = resolve; });
  const reading = callbacks.change({ target: {
    id: "roster-file", value: "lento.csv", files: [{ size: 65, text: async () => { await delayed; return "nombre,equipo\nAlguien Demo,Comercial"; } }],
  } });
  callbacks.click({ target: { closest: () => ({ id: "reset", dataset: {} }) } });
  resolveReading();
  await reading;
  assert.equal(runtime.state().people.length, 7);
  assert.match(elements["#flash"].textContent, /escenario cambió/);

  navigate("crm");
  action("move", "d1");
  assert.equal(runtime.state().deals.find(p => p.id === "d1").stage, "Propuesta");

  navigate("finanzas");
  action("price");
  assert.equal(runtime.price(), 100);
  // El reset restaura siete licencias ficticias: 7 × $100 + IVA = $812.
  assert.match(elements["#content"].innerHTML, /812/);

  navigate("soporte");
  assert.equal(elements["#tour-progress"].textContent, "Módulo 6 de 6");
  assert.equal(elements["#tour-next"].disabled, true);
  let prevented = false;
  callbacks.submit({ target: { id: "ticket-form" }, preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(runtime.state().tickets.length, 2);

  elements["#role-switch"].value = "Líder";
  callbacks["#role-switch:change"]({ target: { value: "Líder" } });
  navigate("inicio");
  assert.match(elements["#content"].innerHTML, /Tu equipo, en una sola vista/);
  assert.match(elements["#content"].innerHTML, /Customer Success/);
  navigate("equipos");
  assert.doesNotMatch(elements["#content"].innerHTML, /Mar Vega|Sofía Ríos|Iván Ponce|Eva León|Luis Mora/);
  assert.match(elements["#content"].innerHTML, /Ana Torres|Leo Cruz/);
  assert.match(elements["#content"].innerHTML, /data-action="offboard"[^>]+disabled/);
  assert.match(elements["#content"].innerHTML, /id="roster-file"[^>]+disabled/);
  action("offboard", "p1");
  assert.equal(runtime.state().people.find(p => p.id === "p1").active, true);
  assert.match(elements["#flash"].textContent, /Solo el administrador/);
  action("activate-invite", "p8");
  assert.match(elements["#flash"].textContent, /Solo el administrador/);
  await callbacks.change({ target: { id: "roster-file", value: "lider.csv", files: [
    { size: 50, text: async () => "nombre,equipo\\nPersona Ficticia,Comercial" },
  ] } });
  assert.equal(runtime.state().people.length, 7);
  assert.match(elements["#flash"].textContent, /Solo el administrador/);
  // Un líder solo administra su propio equipo ficticio, incluso con inputs manipulados.
  elements["#invite-team"].value = "Operaciones";
  elements["#invite-name"].value = "Persona Otras";
  callbacks.submit({ target: { id: "invite-form" }, preventDefault() {} });
  assert.equal(runtime.state().people.length, 7);
  assert.match(elements["#flash"].textContent, /solo puede agregar/);
  elements["#invite-team"].value = "Customer Success";
  elements["#invite-name"].value = "Nueva Líder Demo";
  callbacks.submit({ target: { id: "invite-form" }, preventDefault() {} });
  assert.equal(runtime.state().people.length, 8);
  assert.equal(runtime.state().people.at(-1).team, "Customer Success");
  action("send-invites");
  assert.equal(runtime.state().people.at(-1).status, "Invitado (demo)");
  navigate("academia");
  assert.doesNotMatch(elements["#content"].innerHTML, /Mar Vega.*Account Manager/);
  elements["#assign-to"].value = "p3";
  action("assign", "c2");
  assert.match(elements["#flash"].textContent, /fuera de tu equipo/);
  assert.equal(runtime.state().people.find(p => p.id === "p3").courses.includes("c2"), false);
  navigate("crm");
  assert.match(elements["#content"].innerHTML, /Pipeline disponible para administración/);
  assert.doesNotMatch(elements["#content"].innerHTML, /Lumen \(ficticia\)|18,500/);
  action("move", "d1");
  assert.match(elements["#flash"].textContent, /Solo el administrador/);
  assert.equal(runtime.state().deals.find(d => d.id === "d1").stage, "Propuesta");
  navigate("finanzas");
  assert.match(elements["#content"].innerHTML, /solo para tu equipo de Customer Success/);
  assert.match(elements["#content"].innerHTML, /Asientos activos/);

  elements["#role-switch"].value = "Colaborador";
  callbacks["#role-switch:change"]({ target: { value: "Colaborador" } });
  navigate("inicio");
  assert.match(elements["#content"].innerHTML, /Tu aprendizaje, de principio a fin/);
  assert.doesNotMatch(elements["#content"].innerHTML, /Pipeline completamente simulado/);
  navigate("equipos");
  assert.match(elements["#content"].innerHTML, /Ana Torres/);
  assert.doesNotMatch(elements["#content"].innerHTML, /Leo Cruz|Mar Vega/);
  navigate("crm");
  assert.match(elements["#content"].innerHTML, /Pipeline disponible para administración/);
  assert.doesNotMatch(elements["#content"].innerHTML, /Punto Norte \(ficticia\)/);
  action("move", "d2");
  assert.match(elements["#flash"].textContent, /solo lectura/);
  navigate("finanzas");
  assert.match(elements["#content"].innerHTML, /Vista no disponible para colaboradores/);
  assert.doesNotMatch(elements["#content"].innerHTML, /Total hipotético/);
  navigate("academia");
  action("assign", "c3");
  assert.equal(runtime.state().people.find(p => p.id === "p2").courses.includes("c3"), false);
  assert.match(elements["#flash"].textContent, /solo lectura/);

  click({ id: "reset", dataset: {} });
  assert.ok(runtime.state().people.every(person => person.active));
  assert.equal(runtime.state().tickets.length, 1);
});
