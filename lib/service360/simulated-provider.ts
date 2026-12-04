export const SIMULATED_CHANNELS = ["whatsapp", "email", "messenger", "instagram", "web_chat", "form", "sms", "telegram", "phone", "api"] as const;
export type SimulatedChannel = typeof SIMULATED_CHANNELS[number];
type MessageEventKind = "message.received" | "message.replied";
type CallEventKind = "call.ringing" | "call.answered" | "call.completed" | "call.missed";
type SimulationEventKind = MessageEventKind | CallEventKind;

export type SimulationEvent = {
  eventId: string;
  threadId: string;
  kind: SimulationEventKind;
} & ({ channel: Exclude<SimulatedChannel, "phone">; kind: MessageEventKind } |
  { channel: "phone"; kind: CallEventKind });

export type SimulatedThread = {
  threadId: string;
  channel: SimulatedChannel;
  events: readonly SimulationEvent[];
};

type ProviderAdapter = {
  message(channel: Exclude<SimulatedChannel, "phone">, eventId: string, threadId: string, kind: MessageEventKind): SimulationEvent;
  call(eventId: string, threadId: string, kind: CallEventKind): SimulationEvent;
};

/** Deterministic fixtures only. The adapter accepts opaque IDs and never accesses a network. */
export const simulatedProvider: ProviderAdapter = {
  message: (channel, eventId, threadId, kind) => ({ channel, eventId, threadId, kind }),
  call: (eventId, threadId, kind) => ({ channel: "phone", eventId, threadId, kind }),
};

export function applySimulatedEvent(thread: SimulatedThread, event: SimulationEvent): SimulatedThread {
  if (event.threadId !== thread.threadId || event.channel !== thread.channel ||
      thread.events.some((entry) => entry.eventId === event.eventId)) return thread;

  const last = thread.events.at(-1)?.kind;
  const allowed = event.channel === "phone"
    ? (last === undefined && event.kind === "call.ringing") ||
      (last === "call.ringing" && (event.kind === "call.answered" || event.kind === "call.missed")) ||
      (last === "call.answered" && event.kind === "call.completed")
    : event.kind === "message.received" || (last === "message.received" && event.kind === "message.replied");

  return allowed ? { ...thread, events: [...thread.events, event] } : thread;
}
