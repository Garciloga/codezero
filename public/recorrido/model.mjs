// Garciloga · recorrido visual aislado. No services, persistence, billing or PII.
export const REASONS = Object.freeze(["Renuncia voluntaria", "Despido", "Fin de contrato", "Jubilación"]);
export const STAGES = Object.freeze(["Prospecto", "Calificado", "Propuesta", "Ganado"]);

export function createScenario() {
  return {
    people: [
      { id: "p1", name: "Ana Torres", team: "Customer Success", role: "CSM", active: true, courses: ["c1"] },
      { id: "p2", name: "Leo Cruz", team: "Customer Success", role: "Onboarding", active: true, courses: [] },
      { id: "p3", name: "Mar Vega", team: "Comercial", role: "Account Manager", active: true, courses: [] },
      { id: "p4", name: "Sofía Ríos", team: "Operaciones", role: "Coordinación", active: true, courses: [] },
      { id: "p5", name: "Iván Ponce", team: "Comercial", role: "Ejecutivo", active: true, courses: [] },
      { id: "p6", name: "Eva León", team: "Operaciones", role: "Analista", active: true, courses: [] },
      { id: "p7", name: "Luis Mora", team: "Comercial", role: "Ejecutivo", active: true, courses: [] },
    ],
    courses: [
      { id: "c1", title: "Fundamentos de Customer Success", lessons: 8, level: "Inicial" },
      { id: "c2", title: "Conversaciones de valor", lessons: 6, level: "Intermedio" },
      { id: "c3", title: "Liderazgo y 1:1", lessons: 10, level: "Avanzado" },
    ],
    deals: [
      { id: "d1", account: "Lumen (ficticia)", title: "Programa de adopción", stage: "Calificado", amount: 18500 },
      { id: "d2", account: "Áurea (ficticia)", title: "Ruta de liderazgo", stage: "Prospecto", amount: 9200 },
      { id: "d3", account: "Punto Norte (ficticia)", title: "Capacitación por rol", stage: "Propuesta", amount: 14400 },
    ],
    tickets: [
      { id: "t1", title: "Ejemplo: consultar una lección", status: "Abierto" },
    ],
    history: [],
  };
}


const SAMPLE_TEAMS = ["Customer Success", "Comercial", "Operaciones"];

export function addPendingPerson(state, rawName, team) {
  if (typeof rawName !== "string") throw new TypeError("Nombre inválido");
  const name = rawName.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) throw new RangeError("El nombre debe tener entre 2 y 60 caracteres");
  if (!SAMPLE_TEAMS.includes(team)) throw new RangeError("Equipo desconocido");
  if (state.people.some(p => p.name.toLocaleLowerCase("es-MX") === name.toLocaleLowerCase("es-MX"))) {
    throw new RangeError("La persona ya aparece en el escenario de demostración");
  }
  const id = "p" + (state.people.reduce((max, p) => Math.max(max, Number(p.id.slice(1)) || 0), 0) + 1);
  return {
    ...state,
    people: [...state.people, { id, name, team, role: "Pendiente de asignación", active: false, status: "Pendiente", courses: [] }],
    history: [...state.history, { type: "alta-demo", personId: id }],
  };
}

export function sendPendingInvitations(state) {
  const pending = state.people.filter(person => person.status === "Pendiente").length;
  if (!pending) return state;
  return {
    ...state,
    people: state.people.map(person => person.status === "Pendiente" ? { ...person, status: "Invitado (demo)" } : person),
    history: [...state.history, { type: "invitaciones-demo", total: pending }],
  };
}

export function activePeople(state) {
  return state.people.filter(person => person.active);
}

export function deactivatePerson(state, id, reason) {
  if (!REASONS.includes(reason)) throw new RangeError("Motivo de baja inválido");
  const person = state.people.find(item => item.id === id);
  if (!person) throw new RangeError("Persona inexistente");
  if (!person.active) return state;
  return {
    ...state,
    people: state.people.map(item => item.id === id ? { ...item, active: false, reason } : item),
    history: [...state.history, { type: "baja-demo", personId: id, reason }],
  };
}

export function assignCourse(state, personId, courseId) {
  if (!state.courses.some(course => course.id === courseId)) throw new RangeError("Curso desconocido");
  const person = state.people.find(item => item.id === personId);
  if (!person || !person.active) throw new RangeError("Persona no elegible");
  if (person.courses.includes(courseId)) return state;
  return {
    ...state,
    people: state.people.map(item => item.id === personId ? { ...item, courses: [...item.courses, courseId] } : item),
    history: [...state.history, { type: "asignación-demo", personId, courseId }],
  };
}

export function moveOpportunity(state, id) {
  const deal = state.deals.find(item => item.id === id);
  if (!deal) throw new RangeError("Oportunidad desconocida");
  const index = STAGES.indexOf(deal.stage);
  if (index < 0) throw new RangeError("Etapa desconocida");
  if (index === STAGES.length - 1) return state;
  return {
    ...state,
    deals: state.deals.map(item => item.id === id ? { ...item, stage: STAGES[index + 1] } : item),
    history: [...state.history, { type: "etapa-demo", dealId: id }],
  };
}

export function createTicket(state, title) {
  if (typeof title !== "string") throw new TypeError("Descripción inválida");
  const clean = title.trim().replace(/\s+/g, " ");
  if (clean.length < 5 || clean.length > 100) throw new RangeError("Escribe entre 5 y 100 caracteres");
  const id = "t" + (state.tickets.reduce((n, t) => Math.max(n, Number(t.id.slice(1)) || 0), 0) + 1);
  return {
    ...state,
    tickets: [...state.tickets, { id, title: clean, status: "Abierto" }],
    history: [...state.history, { type: "ticket-demo", ticketId: id }],
  };
}

export function billingPreview(state, unitPrice = 199) {
  if (!Number.isInteger(unitPrice) || unitPrice < 0 || unitPrice > 100000) throw new RangeError("Precio de ejemplo inválido");
  const seats = activePeople(state).length;
  const base = seats * unitPrice;
  const tax = Math.round(base * 0.16 * 100) / 100;
  return { seats, unitPrice, base, tax, total: Math.round((base + tax) * 100) / 100 };
}
