type RoutingAgent = {
  id: number;
  department: number;
  channels: readonly number[];
  available: boolean;
  capacity: number;
  activeTickets: number;
};

export function chooseService360Assignee(
  ticket: { department: number; channel: number },
  agents: readonly RoutingAgent[],
): number | null {
  const eligible = agents.filter((agent) =>
    agent.available &&
    agent.department === ticket.department &&
    agent.channels.includes(ticket.channel) &&
    agent.activeTickets < agent.capacity);
  eligible.sort((left, right) => left.activeTickets - right.activeTickets || left.id - right.id);
  return eligible[0]?.id ?? null;
}
