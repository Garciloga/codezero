/**
 * Política del checklist de salida (offboarding). Módulo PURO (sin servidor ni BD) para poder probarlo.
 *
 * Quién gestiona: owner/admin, o manager/supervisor con la concesión `can_offboard` sobre el equipo de la persona
 * (la misma regla que las bajas programadas, decidida en BD por `company_can_offboard`). Nadie gestiona su propia salida.
 * La persona solo ve su checklist si gestión se lo comparte, y solo las tareas que le tocan a ella.
 * La onboarding NO está aquí: ya existe en Operaciones (business_ops_onboardings).
 */

export type Area = "HR" | "IT" | "MANAGER" | "EMPLOYEE";
export type TaskStatus = "PENDING" | "DONE" | "SKIPPED";
export type RunStatus = "OPEN" | "COMPLETED" | "CANCELLED";
/** Cómo ve el actor la salida: gestiona, es la persona (compartida) o no tiene acceso. */
export type Mode = "MANAGE" | "SELF" | "NONE";

export const AREAS: Area[] = ["HR", "IT", "MANAGER", "EMPLOYEE"];
export const AREA_LABEL: Record<Area, string> = {HR: "RR. HH.", IT: "TI", MANAGER: "Líder", EMPLOYEE: "La persona"};
export const MAX_TASKS_PER_RUN = 60;
export const MAX_PAST_DAYS = 30;
export const MAX_FUTURE_DAYS = 365;

export const isArea = (v: unknown): v is Area => typeof v === "string" && (AREAS as string[]).includes(v);

export type DefaultTask = {title: string; description: string; area: Area; offsetDays: number; required: boolean};

/**
 * Tareas sugeridas. `offsetDays` es relativo al último día de trabajo (negativo = antes). No son consejo legal ni
 * fiscal: el finiquito y los trámites ante autoridades los define la empresa con su especialista.
 */
export const DEFAULT_TASKS: readonly DefaultTask[] = [
  {area: "MANAGER", offsetDays: -7, required: true, title: "Reunión de traspaso con la persona y su sucesor", description: "Repasar pendientes, contactos clave y decisiones en curso."},
  {area: "MANAGER", offsetDays: -5, required: true, title: "Reasignar clientes, proyectos y tareas abiertas", description: "Cada elemento abierto debe tener nuevo responsable antes del último día."},
  {area: "EMPLOYEE", offsetDays: -5, required: true, title: "Documentar pendientes y dónde está cada archivo", description: "Dejar por escrito el estado de lo que está en curso y la ubicación de los archivos de trabajo."},
  {area: "EMPLOYEE", offsetDays: -3, required: false, title: "Descargar una copia de tus documentos personales del archivero", description: "Abre Mis documentos y descarga lo que quieras conservar."},
  {area: "HR", offsetDays: -3, required: true, title: "Calcular y revisar el finiquito", description: "Revisarlo con el responsable de nómina o con un especialista laboral."},
  {area: "MANAGER", offsetDays: -2, required: false, title: "Entrevista de salida", description: "Conversación para recoger aprendizajes de la persona sobre el equipo y el trabajo."},
  {area: "IT", offsetDays: -1, required: true, title: "Transferir la propiedad de archivos y cuentas compartidas", description: "Documentos, carpetas y cuentas que solo la persona administra."},
  {area: "HR", offsetDays: -1, required: true, title: "Cerrar asistencia, horas extra y ausencias pendientes", description: "Resolver solicitudes abiertas de asistencia, horas extra y Time Off."},
  {area: "EMPLOYEE", offsetDays: 0, required: true, title: "Entregar equipo de cómputo y accesorios", description: "Laptop, cargador, teléfono y demás equipo asignado."},
  {area: "EMPLOYEE", offsetDays: 0, required: true, title: "Entregar credencial, llaves y tarjetas", description: "Todo lo que da acceso físico a las instalaciones."},
  {area: "IT", offsetDays: 0, required: true, title: "Revocar accesos a sistemas y correo", description: "Retirar permisos, cerrar sesiones y desactivar cuentas de la persona."},
  {area: "IT", offsetDays: 0, required: true, title: "Recuperar y limpiar los dispositivos entregados", description: "Respaldar lo necesario y restablecer el equipo."},
  {area: "HR", offsetDays: 0, required: true, title: "Archivar los documentos de salida", description: "Carta de renuncia o terminación y finiquito firmado, en el archivero de la persona. Puedes pedir acuse o firma desde Documentos."},
  {area: "HR", offsetDays: 1, required: true, title: "Registrar la baja con la autoridad y el proveedor de nómina", description: "Los plazos y trámites los define la empresa con su especialista."},
  {area: "HR", offsetDays: 1, required: true, title: "Programar la baja del asiento en Garciloga", description: "Desde Licencias, programa la baja y, si aplica, el sucesor."},
];

/** Suma días a una fecha YYYY-MM-DD sin depender de la zona horaria del servidor. */
export function addDays(day: string, days: number): string {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Fecha válida y dentro de la ventana permitida (30 días atrás a un año). `today` se inyecta para poder probarlo. */
export function parseLastDay(raw: unknown, today: string): {ok: true; value: string} | {ok: false} {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return {ok: false};
  const d = new Date(raw + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== raw) return {ok: false};
  const days = Math.round((d.getTime() - new Date(today + "T00:00:00Z").getTime()) / 86_400_000);
  if (days < -MAX_PAST_DAYS || days > MAX_FUTURE_DAYS) return {ok: false};
  return {ok: true, value: raw};
}

export type NewTask = {title: string; description: string | null; area: Area; dueOn: string; required: boolean; sortOrder: number};

/** Tareas iniciales de una salida. Una fecha que ya pasó se lleva a hoy: no se crean tareas "vencidas" por diseño. */
export function buildTasks(lastDay: string, today: string): NewTask[] {
  return DEFAULT_TASKS.map((t, i) => {
    const due = addDays(lastDay, t.offsetDays);
    return {title: t.title, description: t.description, area: t.area, dueOn: due < today ? today : due, required: t.required, sortOrder: (i + 1) * 10};
  });
}

/** ¿Puede este modo marcar o reabrir esta tarea? Gestión: cualquiera. Persona: solo las suyas, y solo marcarlas como hechas. */
export function canResolveTask(mode: Mode, area: Area, to: TaskStatus, from: TaskStatus): boolean {
  if (mode === "MANAGE") return true;
  if (mode === "SELF") return area === "EMPLOYEE" && from === "PENDING" && to === "DONE";
  return false;
}

/** La persona solo ve las tareas que le tocan; gestión ve todas. */
export function visibleTasks<T extends {area: Area}>(mode: Mode, tasks: T[]): T[] {
  if (mode === "MANAGE") return tasks;
  if (mode === "SELF") return tasks.filter(t => t.area === "EMPLOYEE");
  return [];
}

export type Progress = {total: number; done: number; skipped: number; pending: number; requiredPending: number; percent: number};
export function progress(tasks: {status: TaskStatus; required: boolean}[]): Progress {
  const total = tasks.length, done = tasks.filter(t => t.status === "DONE").length, skipped = tasks.filter(t => t.status === "SKIPPED").length;
  const pending = total - done - skipped;
  const requiredPending = tasks.filter(t => t.required && t.status === "PENDING").length;
  return {total, done, skipped, pending, requiredPending, percent: total ? Math.round(((done + skipped) / total) * 100) : 0};
}

/** Se puede cerrar la salida cuando no queda ninguna tarea obligatoria pendiente. */
export const canCloseRun = (p: Progress) => p.total > 0 && p.requiredPending === 0;

export const isOverdue = (status: TaskStatus, dueOn: string, today: string) => status === "PENDING" && dueOn < today;

export function sanitizeTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim();
  return clean.length >= 2 && clean.length <= 160 ? clean : null;
}

export function sanitizeNote(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  // eslint-disable-next-line no-control-regex
  const clean = raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  return clean ? clean.slice(0, 500) : null;
}

export const OFFBOARDING_ERRORS: Record<string, string> = {
  NOT_FOUND: "No encontramos ese elemento.", FORBIDDEN: "No tienes permiso para esta acción.",
  RUN_EXISTS: "Esta persona ya tiene una salida abierta.", CANNOT_SELF: "No puedes gestionar tu propia salida.",
  INVALID_DATE: "Elige una fecha de hasta 30 días atrás y un año adelante.", INVALID_TITLE: "Escribe un título de 2 a 160 caracteres.",
  INVALID_AREA: "Elige el área responsable.", NOTE_REQUIRED: "Explica brevemente por qué se omite (mínimo 3 caracteres).",
  RUN_CLOSED: "Esta salida ya está cerrada.", REQUIRED_PENDING: "Aún hay tareas obligatorias pendientes.",
  TOO_MANY_TASKS: "Se alcanzó el máximo de tareas de esta salida.", RATE_LIMITED: "Demasiadas acciones seguidas. Espera un momento.",
  INVALID_ORIGIN: "Recarga la página e inténtalo de nuevo.", INVALID_ACTION: "Acción no válida.",
};
