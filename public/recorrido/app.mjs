import { createScenario, activePeople, deactivatePerson, assignCourse, moveOpportunity, createTicket, billingPreview, addPendingPerson, sendPendingInvitations, importRosterCsv, activateInvitedPerson, REASONS, STAGES } from "./model.mjs";

const $ = selector => document.querySelector(selector);
const currency = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: 2 });
const labels = { inicio: "Inicio", academia: "Academia", equipos: "Equipos y licencias", crm: "CRM", finanzas: "Finanzas", soporte: "Soporte" };
const tourOrder = Object.keys(labels);
export function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
let state = createScenario();
let role = "Administrador";
let unitPrice = 199;
let route = Object.hasOwn(labels, location.hash.slice(1)) ? location.hash.slice(1) : "inicio";

const writeAllowed = () => role !== "Colaborador";
const adminOnly = () => role === "Administrador";
const leaderTeam = "Customer Success";
const canManagePerson = person => adminOnly() || (role === "Líder" && person.team === leaderTeam);
const canViewPerson = person => canManagePerson(person) || (role === "Colaborador" && person.id === "p1");
// Solo ilustran los permisos por rol; no sustituyen autorización del backend real.
const note = (message) => { $("#flash").textContent = message; };
const heading = (title, description, label = "Datos ficticios") => `<div class="headline"><div><p class="kicker">Garciloga / ${escapeHTML(labels[route])}</p><h1>${title}</h1><p>${description}</p></div><span class="chip">${label}</span></div>`;
const card = (label, value, detail) => `<article class="card"><p class="kicker">${label}</p><div class="metric">${value}</div><p>${detail}</p></article>`;
const info = (title, detail, target) => `<article class="card"><h2>${title}</h2><p>${detail}</p><button class="button outline small" type="button" data-route="${target}">Explorar módulo →</button></article>`;

function inicio() {
  const active = activePeople(state);
  const lessonsAssigned = state.people.reduce((n, p) => n + p.courses.length, 0);
  const roleTitle = role === "Colaborador" ? "Tu aprendizaje, de principio a fin." : role === "Líder" ? "Tu equipo, en una sola vista." : "Tu organización está en movimiento.";
  if (role === "Colaborador") {
    const learner = state.people.find(person => person.id === "p1");
    const assigned = learner?.courses || [];
    const currentCourses = state.courses.filter(course => assigned.includes(course.id));
    return `<section class="hero"><p class="kicker">Vista de colaborador · Datos ficticios</p><h1>Tu aprendizaje, de principio a fin.</h1><p>Explora tus rutas ilustrativas sin inscribirte, sin subir evidencias y sin guardar progreso real.</p><button class="button" type="button" data-route="academia">Ver mis rutas →</button></section>
    <div class="grid two">
      ${card("Cursos asignados", assigned.length, "Programa ilustrativo para una persona ficticia")}
      ${card("Lecciones disponibles", currentCourses.reduce((sum, item) => sum + item.lessons, 0), "Contenido de ejemplo, sin progreso guardado")}
    </div>
    <div class="section-heading"><h2>Mis siguientes pasos</h2><span class="chip">Perfil colaborador</span></div>
    <div class="grid two">${info("Seguir una ruta", "Explora programas por puesto, sin enviar respuestas ni evaluaciones.", "academia")}
    ${info("Solicitar ayuda", "Prueba un ticket de soporte totalmente local y descartable.", "soporte")}</div>
    <div class="section-heading"><h2>Rutas de aprendizaje asignadas</h2></div>
    <div class="grid two">${currentCourses.length ? currentCourses.map(course => `<article class="card"><p class="kicker">${escapeHTML(course.level)} · ${course.lessons} lecciones</p><h2>${escapeHTML(course.title)}</h2><p>Ejemplo, sin calificaciones ni certificados reales.</p></article>`).join("") : `<article class="card"><p>No hay cursos asignados en el escenario actual.</p></article>`}</div>`;
  }
  if (role === "Líder") {
    const team = active.filter(person => person.team === "Customer Success");
    const assigned = team.reduce((sum, person) => sum + person.courses.length, 0);
    const peopleList = team.map(person => `<div class="row-item"><div class="row-main"><strong>${escapeHTML(person.name)}</strong><small>${escapeHTML(person.role)} · ${person.courses.length} cursos de ejemplo</small></div><span class="tag">Activo</span></div>`).join("");
    return `<section class="hero"><p class="kicker">Vista de líder · Datos ficticios</p><h1>Tu equipo, en una sola vista.</h1><p>Explora colaboración, rutas y necesidades de aprendizaje sin acceder a datos de personas reales.</p><button class="button" type="button" data-route="equipos">Explorar mi equipo →</button></section>
    <div class="grid">
      ${card("Customer Success", team.length, "Integrantes activos de ejemplo")}
      ${card("Rutas asignadas", assigned, "Asignaciones del equipo ilustrativo")}
      ${card("Soporte abierto", state.tickets.filter(item => item.status === "Abierto").length, "Tickets locales de esta visita")}
    </div>
    <div class="section-heading"><h2>Personas del equipo</h2><span class="chip">Customer Success · Demo</span></div>
    <article class="card">${peopleList || `<p class="muted">Sin colaboradores activos en este ejemplo.</p>`}</article>
    <div class="section-heading"><h2>Acciones del líder</h2></div>
    <div class="grid two">${info("Asignar rutas", "Prueba asignaciones locales a integrantes activos.", "academia")}
    ${info("Organizar personas", "Consulta bajas y licencias ficticias para el próximo periodo.", "equipos")}</div>`;
  }
  return `<section class="hero"><p class="kicker">Espacio de trabajo · ${escapeHTML(role)}</p><h1>${roleTitle}</h1><p>Recorre las funciones previstas para Garciloga. Prueba cada módulo con información inventada; las operaciones reales permanecen desactivadas.</p><button class="button" type="button" data-route="academia">Empezar recorrido →</button></section>
  <div class="grid four">
    ${card("Colaboradores activos", active.length, "Licencias ilustrativas en uso")}
    ${card("Asignaciones", lessonsAssigned, "Cursos en el escenario")}
    ${card("Oportunidades", state.deals.length, "Pipeline completamente simulado")}
    ${card("Tickets", state.tickets.length, "Sin enviar solicitudes reales")}
  </div>
  <div class="section-heading"><h2>Tu recorrido por la plataforma</h2><span class="chip">6 módulos</span></div>
  <div class="grid">${info("Academia por rol", "Catálogo y asignación de rutas sin guardar progreso real.", "academia")}
  ${info("Equipos y licencias", "Administra altas, bajas y capacidad de la organización ficticia.", "equipos")}
  ${info("CRM propio", "Mueve oportunidades entre etapas del pipeline.", "crm")}
  ${info("Finanzas", "Calcula una estimación ficticia por licencia, base e IVA.", "finanzas")}
  ${info("Soporte", "Registra tickets simulados que solo existen en esta sesión.", "soporte")}
  ${info("Control del perfil", "Cambia entre administrador, líder y colaborador desde la cabecera.", "inicio")}</div>`;
}

function academia() {
  const active = activePeople(state).filter(canViewPerson);
  return heading("Aprender para desempeñarse mejor", "Asigna cursos a personas ficticias y comprueba cómo cambia el total de asignaciones.", "Academia · demo") +
    `<div class="grid two"><article class="card"><h2>Asignar un curso</h2>
    <label class="field" for="assign-to">Colaborador activo
    <select id="assign-to">${active.map(p => `<option value="${p.id}">${escapeHTML(p.name)} · ${escapeHTML(p.role)}</option>`).join("")}</select></label>
    <p>Las asignaciones solo afectan al escenario de este navegador.</p>
    </article><article class="card"><h2>Mis rutas ilustrativas</h2><div class="metric">${state.people.filter(canViewPerson).reduce((sum, p) => sum + p.courses.length, 0)}</div><p>Asignaciones de prueba registradas en esta sesión.</p></article></div>
    <div class="section-heading"><h2>Catálogo de formación</h2></div>
    <div class="grid">${state.courses.map(c => `<article class="card"><p class="kicker">${escapeHTML(c.level)} · ${c.lessons} lecciones</p><h2>${escapeHTML(c.title)}</h2><p>Competencias y contenidos demostrativos.</p><div class="progress" aria-hidden="true"><span style="width:${Math.min(90,c.lessons * 7)}%"></span></div><div class="form-actions"><button type="button" class="button small" data-action="assign" data-id="${c.id}" ${writeAllowed() ? "" : "disabled"}>Asignar en demo</button></div></article>`).join("")}</div>
    <div class="section-heading"><h2>Personas y rutas asignadas</h2></div>
    <div class="card">${state.people.filter(canViewPerson).map(p => `<div class="row-item"><div class="row-main"><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.role)} · ${p.active ? "Activo" : "Baja simulada"}</small></div><span class="tag">${p.courses.length} cursos</span></div>`).join("")}</div>`;
}

function equipos() {
  const visible = state.people.filter(canViewPerson);
  const active = visible.filter(person => person.active);
  return heading("Organiza equipos con claridad", "Prueba el flujo de bajas y visualiza cómo se liberaría una licencia al renovar, sin escribir datos reales.", "Gestión · demo") +
    `<div class="grid">${card("Activos", active.length, "Personas habilitadas en este ejemplo")}
    ${card("Bajas simuladas", visible.filter(p => !p.active && (p.status === "Baja simulada" || !p.status)).length, "Sin mensajes enviados")}
    ${card("Invitaciones pendientes", visible.filter(p => p.status === "Pendiente").length, "Sin correos reales")}
    ${card("Invitadas en demo", visible.filter(p => p.status === "Invitado (demo)").length, "Sin crear cuentas reales")}
    ${card("Licencias al renovar", active.length, "Capacidad de la siguiente renovación ficticia")}</div>
    <div class="section-heading"><h2>Altas e invitaciones ficticias</h2></div>
    <article class="card"><form id="invite-form" class="fields">
      <label class="field" for="invite-name">Nombre inventado
      <input id="invite-name" type="text" minlength="2" maxlength="60" required placeholder="Ej. Paula Demo" autocomplete="off" ${writeAllowed() ? "" : "disabled"}></label>
      <label class="field" for="invite-team">Equipo ilustrativo
      <select id="invite-team" ${writeAllowed() ? "" : "disabled"}>${adminOnly() ? "<option>Customer Success</option><option>Comercial</option><option>Operaciones</option>" : "<option>Customer Success</option>"}</select></label>
      <button class="button" type="submit" ${writeAllowed() ? "" : "disabled"}>Agregar sin invitar</button>
      <button class="button outline" type="button" data-action="send-invites" ${writeAllowed() ? "" : "disabled"}>Enviar todas las invitaciones (simulado)</button>
    </form><p>Los registros quedan pendientes de invitación. Pulsar el botón no envía correos reales ni crea usuarios.</p>
    <div class="section-heading"><h2>Importación CSV ficticia</h2></div>
    <label class="field" for="roster-file">Seleccionar archivo CSV (máximo 40 KB, 100 filas)
    <input type="file" id="roster-file" accept=".csv,text/csv" ${adminOnly() ? "" : "disabled"}></label>
    <p>Solo nombres inventados. Formato: <code>nombre,equipo</code>. Equipos válidos: Customer Success, Comercial u Operaciones. El archivo se procesa exclusivamente en tu navegador.</p></article>
    <div class="section-heading"><h2>Colaboradores de ejemplo</h2></div>
    <div class="card"><div class="data-list">${visible.map(p => `<div class="person">
      <div><strong>${escapeHTML(p.name)}</strong><span>${escapeHTML(p.role)}</span></div>
      <div><span>${escapeHTML(p.team)}</span></div>
      <div><span class="tag ${p.active ? "" : "off"}">${p.active ? "Activo" : (p.status || "Baja simulada")}</span></div>
      <div class="actions">${p.active ? `<label class="field" for="reason-${p.id}"><span>Motivo</span><select id="reason-${p.id}" ${adminOnly() ? "" : "disabled"}>${REASONS.map(x => `<option value="${escapeHTML(x)}">${escapeHTML(x)}</option>`).join("")}</select></label>
      <button type="button" class="button danger small" data-action="offboard" data-id="${p.id}" ${adminOnly() ? "" : "disabled"}>Simular baja</button>` : `<span class="muted">${escapeHTML(p.reason || p.status || "")}</span>
      ${p.status === "Invitado (demo)" ? `<button type="button" class="button small" data-action="activate-invite" data-id="${p.id}" ${adminOnly() ? "" : "disabled"}>Simular activación</button>` : ""}`}</div>
    </div>`).join("")}</div></div>
    <p class="note" style="margin-top:16px">Política ilustrativa: una baja no implica cobrar automáticamente la licencia para siempre. El próximo periodo de ejemplo utiliza la cantidad de personas activas.</p>`;
}

function crm() {
  if (!adminOnly()) {
    return heading("CRM · Vista de demostración", "El pipeline completo es ilustrativo y solo está disponible para el perfil administrador.", "Acceso restringido · demo") +
      `<article class="card"><h2>Pipeline disponible para administración</h2><p>Esta vista demuestra una separación de permisos. No hay datos de clientes reales, contratos ni oportunidades comerciales activas.</p><button type="button" class="button outline" data-route="inicio">Regresar al inicio</button></article>`;
  }
  const won = state.deals.filter(d => d.stage === "Ganado").length;
  return heading("Un CRM conectado a tu operación", "Mueve oportunidades ficticias de una etapa a la siguiente y conoce la estructura del pipeline.", "CRM · demo") +
    `<div class="grid">${card("Oportunidades", state.deals.length, "Cuentas inventadas")}
    ${card("En propuesta", state.deals.filter(d => d.stage === "Propuesta").length, "En negociación simulada")}
    ${card("Ganadas", won, "Ninguna transacción realizada")}</div>
    <div class="section-heading"><h2>Pipeline de ejemplo</h2></div>
    <div class="pipeline">${STAGES.map(stage => `<section class="pipeline-col"><h3>${stage} <span>${state.deals.filter(d => d.stage === stage).length}</span></h3>
    ${state.deals.filter(d => d.stage === stage).map(d => `<article class="card"><strong>${escapeHTML(d.account)}</strong><p>${escapeHTML(d.title)}</p><strong>${currency.format(d.amount)}*</strong>
    <div class="form-actions"><button type="button" class="button small wide" data-action="move" data-id="${d.id}" ${stage === "Ganado" || !writeAllowed() ? "disabled" : ""}>Avanzar etapa →</button></div></article>`).join("") || `<p class="muted">Sin oportunidades</p>`}</section>`).join("")}</div>
    <p class="muted" style="margin-top:14px">* Montos ilustrativos. Avanzar a «Ganado» no crea un contrato ni un cobro.</p>`;
}

function finanzas() {
  if (role === "Colaborador") {
    return heading("Finanzas de tu organización", "Esta vista ilustrativa está reservada a administración y líderes de equipo. No se muestran importes para el perfil colaborador.", "Acceso no disponible · demo") +
      '<article class="card"><h2>Vista no disponible para colaboradores</h2><p>En la aplicación real este acceso dependerá de permisos verificados en el servidor. Aquí solo simulamos la experiencia.</p><button class="button outline" data-route="academia">Volver a Academia</button></article>';
  }
  const visibleState = adminOnly() ? state : { ...state, people: state.people.filter(canViewPerson) };
  const preview = billingPreview(visibleState, unitPrice);
  return heading("Comprende las licencias y sus números", adminOnly() ? "Ejemplo organizacional de facturación ficticia con IVA separado. No está vinculado a Stripe ni al SAT." : "Cálculo ilustrativo solo para tu equipo de Customer Success. No es un cobro ni refleja precios comerciales.", "Finanzas · demo") +
    `<div class="grid two"><article class="card"><h2>Simulador de renovación</h2><label class="field" for="price">Precio hipotético por licencia (MXN, antes de IVA)
    <input id="price" type="number" inputmode="numeric" min="0" max="100000" step="1" value="${unitPrice}" ${writeAllowed() ? "" : "disabled"}></label><div class="form-actions"><button type="button" class="button" data-action="price" ${writeAllowed() ? "" : "disabled"}>Actualizar simulación</button></div>
    <p>No utiliza ni modifica los precios reales de Garciloga.</p></article>
    <article class="card"><h2>Resumen ficticio</h2><div class="summary">
    <div><span>Asientos activos</span><strong>${preview.seats}</strong></div>
    <div><span>Precio ilustrativo</span><strong>${currency.format(preview.unitPrice)}</strong></div>
    <div><span>Subtotal</span><strong>${currency.format(preview.base)}</strong></div>
    <div><span>IVA ejemplo (16 %)</span><strong>${currency.format(preview.tax)}</strong></div>
    <div class="total"><span>Total hipotético</span><strong>${currency.format(preview.total)}</strong></div></div></article></div>
    <div class="section-heading"><h2>Una experiencia financiera clara</h2></div>
    <div class="grid">${info("Licencias transparentes", "Ajuste de asientos al renovar, demostrado de forma local.", "equipos")}
    <article class="card"><h2>Facturación CFDI</h2><span class="tag off">En desarrollo</span><p>No hay timbrado PAC, factura real ni registros fiscales en esta demostración.</p></article>
    <article class="card"><h2>Conciliación Stripe</h2><span class="tag off">En QA independiente</span><p>No se conectan cuentas, se ejecutan pagos ni se descargan datos financieros.</p></article></div>`;
}

function soporte() {
  return heading("Soporte al alcance de tu equipo", "Simula un reporte. La solicitud no sale del navegador y desaparece al recargar.", "Centro de ayuda · demo") +
    `<div class="grid two"><article class="card"><h2>Nuevo ticket de ejemplo</h2>
    <form id="ticket-form"><label class="field" for="ticket-title">Describe la solicitud ficticia
    <input id="ticket-title" name="title" type="text" minlength="5" maxlength="100" required autocomplete="off" placeholder="Ej. Necesito revisar mi siguiente curso"></label>
    <div class="form-actions"><button class="button" type="submit">Crear ticket simulado</button></div></form>
    <p>Sin capturas, correos, archivos ni envío externo.</p></article>
    <article class="card"><h2>Bandeja ilustrativa</h2><div class="metric">${state.tickets.length}</div><p>Tickets creados solo durante esta visita.</p></article></div>
    <div class="section-heading"><h2>Solicitudes de prueba</h2></div><div class="card">
    ${state.tickets.map(t => `<div class="row-item"><div class="row-main"><strong>${escapeHTML(t.title)}</strong><small>Referencia ficticia ${escapeHTML(t.id)}</small></div><span class="tag">${escapeHTML(t.status)}</span></div>`).join("")}</div>`;
}

const renderers = { inicio, academia, equipos, crm, finanzas, soporte };
function render() {
  $("#breadcrumb").textContent = labels[route] + " / Demostración";
  $("#role-switch").value = role;
  for (const button of document.querySelectorAll(".nav-item")) {
    const selected = button.dataset.route === route;
    button.classList.toggle("active", selected);
    if (selected) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  $("#content").innerHTML = renderers[route]();
  const currentStep = tourOrder.indexOf(route);
  const previous = $("#tour-prev");
  const next = $("#tour-next");
  const progress = $("#tour-progress");
  if (previous) {
    previous.disabled = currentStep === 0;
    previous.textContent = currentStep ? "← " + labels[tourOrder[currentStep - 1]] : "← Anterior";
  }
  if (next) {
    next.disabled = currentStep === tourOrder.length - 1;
    next.textContent = next.disabled ? "Recorrido completo ✓" : "Siguiente: " + labels[tourOrder[currentStep + 1]] + " →";
  }
  if (progress) progress.textContent = "Módulo " + (currentStep + 1) + " de " + tourOrder.length;
}

function navigate(destination) {
  if (!Object.hasOwn(labels, destination)) return;
  if (route !== destination) {
    route = destination;
    history.pushState(null, "", "#" + destination);
  }
  note("");
  render();
  $("#content").focus();
  $("#content").scrollIntoView?.({ block: "start" });
}

document.addEventListener("click", (event) => {
  const el = event.target.closest("button");
  if (!el) return;
  if (el.dataset.route) return navigate(el.dataset.route);
  if (el.id === "tour-prev" || el.id === "tour-next") {
    const step = tourOrder.indexOf(route) + (el.id === "tour-next" ? 1 : -1);
    if (step >= 0 && step < tourOrder.length) navigate(tourOrder[step]);
    return;
  }
  if (el.id === "reset") {
    state = createScenario();
    unitPrice = 199;
    render();
    note("Escenario restablecido. No se guardó información.");
    return;
  }
  const action = el.dataset.action;
  if (!action) return;
  try {
    if (action !== "ticket" && !writeAllowed()) throw new RangeError("Esta vista es de solo lectura; cambia al perfil administrador o líder.");
    const id = el.dataset.id;
    if (action === "assign") {
      const personId = $("#assign-to").value;
      const previous = state;
      const person = state.people.find(item => item.id === personId);
      if (!person || !canManagePerson(person)) throw new RangeError("No puedes asignar cursos fuera de tu equipo.");
      state = assignCourse(state, personId, id);
      note(previous === state ? "Este curso ya estaba asignado en la demo." : "Asignación simulada. No se enviaron invitaciones.");
    } else if (action === "offboard") {
      if (!adminOnly()) throw new RangeError("Solo el administrador puede simular bajas.");
      const reason = $("#reason-" + id).value;
      state = deactivatePerson(state, id, reason);
      note("Baja simulada. Se actualizó la cantidad de licencias para renovar.");
    } else if (action === "move") {
      if (!adminOnly()) throw new RangeError("Solo el administrador puede mover oportunidades del CRM.");
      state = moveOpportunity(state, id);
      note("Oportunidad avanzada en la demostración.");
    } else if (action === "activate-invite") {
      if (!adminOnly()) throw new RangeError("Solo el administrador puede simular activaciones.");
      state = activateInvitedPerson(state, id);
      note("Cuenta activada solo en la demo. El simulador de licencias mostrará una persona activa adicional.");
    } else if (action === "send-invites") {
      const previous = state;
      state = sendPendingInvitations(state, adminOnly() ? null : leaderTeam);
      note(previous === state ? "No existen invitaciones pendientes." : "Invitaciones marcadas como enviadas. No se envió ningún correo.");
    } else if (action === "price") {
      const entered = Number($("#price").value);
      if ($("#price").value.trim() === "") throw new RangeError("Indica un precio de ejemplo.");
      billingPreview(state, entered);
      unitPrice = entered;
      note("Total hipotético recalculado.");
    }
    render();
  } catch (error) { note(error.message || "No se pudo ejecutar esta simulación."); }
});

document.addEventListener("submit", (event) => {
  if (event.target.id === "invite-form") {
    event.preventDefault();
    try {
      if (!writeAllowed()) throw new RangeError("Solo administrador o líder en esta demostración");
      const team = $("#invite-team").value;
      if (role === "Líder" && team !== leaderTeam) throw new RangeError("El líder solo puede agregar personas a Customer Success.");
      state = addPendingPerson(state, $("#invite-name").value, team);
      render();
      note("Persona ficticia agregada, pendiente de invitación. No se envió correo.");
    } catch (error) { note(error.message || "No fue posible agregar a la persona ficticia."); }
    return;
  }
  if (event.target.id !== "ticket-form") return;
  event.preventDefault();
  try {
    state = createTicket(state, $("#ticket-title").value);
    render();
    note("Ticket creado solo en la simulación. Ninguna notificación enviada.");
  } catch (error) { note(error.message || "Entrada inválida."); }
});

document.addEventListener("change", async (event) => {
  if (event.target.id !== "roster-file") return;
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    if (!adminOnly()) throw new RangeError("Solo el administrador puede importar archivos CSV.");
    if (file.size > 40000) throw new RangeError("CSV demasiado grande; máximo 40 KB.");
    const initialState = state;
    const text = await file.text();
    if (!adminOnly()) throw new RangeError("El perfil cambió durante la lectura del archivo; importar CSV requiere administrador.");
    if (state !== initialState) throw new RangeError("El escenario cambió; selecciona el archivo nuevamente");
    const imported = importRosterCsv(initialState, text);
    state = imported.state;
    render();
    note(imported.imported + " personas ficticias añadidas como pendientes. Ningún correo enviado.");
  } catch (error) {
    note(error.message || "No se pudo importar el CSV ficticio.");
  }
});

$("#role-switch").addEventListener("change", (event) => {
  role = event.target.value;
  if (!["Administrador", "Líder", "Colaborador"].includes(role)) role = "Colaborador";
  note("Vista de " + role + " — no representa autenticación ni permisos reales.");
  render();
});

function syncLocation() {
  const destination = location.hash.slice(1);
  // A keyboard skip-link targets #content, not a learning module.
  // Keep the active module intact instead of resetting the tour to Inicio.
  if (destination === "content") {
    $("#content").focus();
    return;
  }
  route = Object.hasOwn(labels, destination) ? destination : "inicio";
  note("");
  render();
}
window.addEventListener("popstate", syncLocation);
window.addEventListener("hashchange", syncLocation);
render();
