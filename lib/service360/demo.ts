import type { PRIORITY, STATUS } from "./values.ts";

import fixtures from "./demo-fixtures.json" with { type: "json" };

// Fictional names and customer messages use the language of the source scenario.
export const demoCompany = fixtures.company;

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

const priorities = ["normal", "high", "low", "urgent"] as const;
const statuses = ["open", "pending", "resolved", "closed"] as const;
export const DEMO_MINUTE = 720;

export function createDemoTickets(): DemoTicket[] {
  return demoCompany.agents.map((_, i) => {
    const [subject, conversation, recommendation] = fixtures.cases[i % fixtures.cases.length];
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
