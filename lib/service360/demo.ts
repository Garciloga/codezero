import type { PRIORITY, STATUS } from "./values.ts";

export const demoCompany = {
  name: "Grupo Brévela",
  brands: ["Brévela Hogar", "Clara Nodo", "Ruta Nimbo"],
  departments: ["Pedidos", "Facturación", "Asistencia", "Garantías", "Experiencia"],
  supervisors: ["Daniela Vela", "Lucía Prado", "Bruno Solís"],
  agents: [
    "Ana Ríos", "Mario Luna", "Sofía Vidal", "Iván Mora", "Sara Gil",
    "Hugo Rey", "Lina Paz", "Joel León", "Emma Cruz", "Luis Lago",
    "Noa Roca", "Diana Cano", "Raúl Sáez", "Nora Alba", "Pablo Vera",
    "Julia Pons", "Eric Mena", "Inés Sanz", "Rosa Abril", "Leo Navas",
  ],
  channels: ["WhatsApp Business", "Correo electrónico", "Facebook Messenger", "Instagram Direct",
    "Chat web", "Formulario", "SMS", "Telegram", "Telefonía", "API"],
} as const;

type DemoStatus = typeof STATUS[number];
type DemoPriority = typeof PRIORITY[number];
type DemoTicket = {
  id: number;
  subject: string;
  conversation: string;
  recommendation: string;
  brand: number;
  department: number;
  channel: number;
  agent: number;
  priority: DemoPriority;
  status: DemoStatus;
  opened: number;
  firstReply: number | null;
  resolved: number | null;
  deadline: number;
  quality: number | null;
};

const cases = [
  ["Seguimiento de pedido", "Todavía no recibí el pedido. ¿Pueden revisar la entrega?", "Confirma la dirección y revisa el último evento del envío."],
  ["Cargo duplicado", "Veo dos movimientos con el mismo importe en mi estado de cuenta.", "Comprueba si un movimiento es una autorización y el otro un cargo confirmado."],
  ["Ayuda para conectar el servicio", "El equipo nuevo no aparece en la aplicación.", "Pide la versión de la aplicación y comprueba la guía de configuración."],
  ["Reemplazo de un producto", "El producto llegó con un daño visible.", "Solicita una foto y verifica los plazos de garantía antes de prometer un reemplazo."],
  ["Cambio de contacto", "¿Puedo actualizar el correo al que envían las notificaciones?", "Verifica la identidad y confirma el canal preferido antes de actualizarlo."],
] as const;

const priorities = ["normal", "high", "low", "urgent"] as const;
const statuses = ["open", "pending", "resolved", "closed"] as const;
export const DEMO_MINUTE = 720;

export function createDemoTickets(): DemoTicket[] {
  return demoCompany.agents.map((_, i) => {
    const [subject, conversation, recommendation] = cases[i % cases.length];
    const opened = 480 + i * 10;
    const status = statuses[i % statuses.length];
    return {
      id: i + 1, subject, conversation, recommendation,
      brand: i % demoCompany.brands.length, department: i % demoCompany.departments.length,
      channel: i % demoCompany.channels.length, agent: i,
      priority: priorities[(i + Math.floor(i / 4)) % priorities.length], status, opened,
      firstReply: i % 4 === 0 ? null : opened + 5 + i % 15,
      resolved: status === "closed" || status === "resolved" ? opened + 32 + i : null,
      deadline: opened + 120,
      quality: status === "closed" || status === "resolved" ? 74 + i % 23 : null,
    };
  });
}

export function demoMetrics(tickets: DemoTicket[]) {
  const answered = tickets.filter((ticket) => ticket.firstReply !== null);
  const resolved = tickets.filter((ticket) => ticket.resolved !== null);
  const average = (total: number, count: number) => (count ? Math.round(total / count) : null);
  return {
    backlog: tickets.length - resolved.length,
    resolved: resolved.length,
    slaAlerts: tickets.filter((ticket) => ticket.resolved === null && ticket.deadline <= DEMO_MINUTE + 30).length,
    firstResponse: average(answered.reduce((sum, ticket) => sum + ticket.firstReply! - ticket.opened, 0), answered.length),
    resolution: average(resolved.reduce((sum, ticket) => sum + ticket.resolved! - ticket.opened, 0), resolved.length),
  };
}

export function demoSetStatus(ticket: DemoTicket, status: DemoStatus): DemoTicket {
  const resolved = status === "resolved" || status === "closed" ? ticket.resolved ?? DEMO_MINUTE : null;
  return { ...ticket, status, resolved };
}
