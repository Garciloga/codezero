"use client";

import { useRef, useState } from "react";
import { applySimulatedEvent, SIMULATED_CHANNELS, simulatedProvider, type SimulatedChannel, type SimulatedThread, type SimulationEvent } from "../../../lib/service360/simulated-provider";
import { isOption, type Service360Locale } from "../../../lib/service360/values";
import styles from "../workspace.module.css";

const copy = {
  es: {
    heading: "Simular proveedor", channel: "Canal de prueba",
    whatsapp: "WhatsApp Business", email: "Correo electrónico", web_chat: "Chat web", phone: "Telefonía",
    messenger: "Facebook Messenger", instagram: "Instagram Direct", form: "Formulario", sms: "SMS", telegram: "Telegram", api: "API",
    receive: "Simular entrada", reply: "Simular respuesta", ring: "Simular llamada entrante", answer: "Atender llamada",
    complete: "Finalizar llamada", miss: "Marcar como perdida", empty: "Los eventos se muestran al iniciar la simulación.",
    "message.received": "Mensaje recibido", "message.replied": "Respuesta confirmada",
    "call.ringing": "Llamada entrante", "call.answered": "Llamada atendida",
    "call.completed": "Llamada finalizada", "call.missed": "Llamada perdida",
  },
  en: {
    heading: "Simulate provider", channel: "Test channel",
    whatsapp: "WhatsApp Business", email: "Email", web_chat: "Web chat", phone: "Phone",
    messenger: "Facebook Messenger", instagram: "Instagram Direct", form: "Form", sms: "SMS", telegram: "Telegram", api: "API",
    receive: "Simulate incoming message", reply: "Simulate reply", ring: "Simulate incoming call", answer: "Answer call",
    complete: "End call", miss: "Mark as missed", empty: "Start the simulation to see events.",
    "message.received": "Message received", "message.replied": "Reply confirmed",
    "call.ringing": "Incoming call", "call.answered": "Call answered",
    "call.completed": "Call ended", "call.missed": "Missed call",
  },
  pt: {
    heading: "Simular provedor", channel: "Canal de teste",
    whatsapp: "WhatsApp Business", email: "E-mail", web_chat: "Chat web", phone: "Telefonia",
    messenger: "Facebook Messenger", instagram: "Instagram Direct", form: "Formulário", sms: "SMS", telegram: "Telegram", api: "API",
    receive: "Simular mensagem recebida", reply: "Simular resposta", ring: "Simular chamada recebida", answer: "Atender chamada",
    complete: "Encerrar chamada", miss: "Marcar como perdida", empty: "Inicie a simulação para ver os eventos.",
    "message.received": "Mensagem recebida", "message.replied": "Resposta confirmada",
    "call.ringing": "Chamada recebida", "call.answered": "Chamada atendida",
    "call.completed": "Chamada encerrada", "call.missed": "Chamada perdida",
  },
  fr: {
    heading: "Simuler un fournisseur", channel: "Canal de test",
    whatsapp: "WhatsApp Business", email: "E-mail", web_chat: "Chat web", phone: "Téléphonie",
    messenger: "Facebook Messenger", instagram: "Instagram Direct", form: "Formulaire", sms: "SMS", telegram: "Telegram", api: "API",
    receive: "Simuler un message entrant", reply: "Simuler une réponse", ring: "Simuler un appel entrant", answer: "Répondre à l’appel",
    complete: "Terminer l’appel", miss: "Marquer comme manqué", empty: "Lancez la simulation pour voir les événements.",
    "message.received": "Message reçu", "message.replied": "Réponse confirmée",
    "call.ringing": "Appel entrant", "call.answered": "Appel pris",
    "call.completed": "Appel terminé", "call.missed": "Appel manqué",
  },
} as const;

const emptyThread = (channel: SimulatedChannel, sequence = 1): SimulatedThread => ({
  threadId: `demo-${channel}-${sequence}`, channel, events: [],
});

export default function ProviderSimulation({ language, interactive, onEvent }: {
  language: Service360Locale;
  interactive: boolean;
  onEvent: (event: SimulationEvent) => void;
}) {
  const [thread, setThread] = useState(() => emptyThread("whatsapp"));
  const sequence = useRef(1);
  const t = copy[language];
  const last = thread.events.at(-1)?.kind;

  function apply(current: SimulatedThread, event: SimulationEvent) {
    const next = applySimulatedEvent(current, event);
    if (next === current) return;
    setThread(next);
    onEvent(event);
  }

  function simulateMessage(kind: "message.received" | "message.replied") {
    if (thread.channel === "phone") return;
    const eventId = `${thread.threadId}-${thread.events.length + 1}`;
    apply(thread, simulatedProvider.message(thread.channel, eventId, thread.threadId, kind));
  }

  function simulateCall(kind: "call.ringing" | "call.answered" | "call.completed" | "call.missed") {
    if (thread.channel !== "phone") return;
    const current = kind === "call.ringing" && (last === "call.completed" || last === "call.missed")
      ? emptyThread("phone", ++sequence.current) : thread;
    const eventId = `${current.threadId}-${current.events.length + 1}`;
    apply(current, simulatedProvider.call(eventId, current.threadId, kind));
  }

  return <section className={styles.panel} aria-labelledby="provider-demo-heading">
    <h2 id="provider-demo-heading">{t.heading}</h2>
    <div className={styles.form}>
      <label>{t.channel}<select disabled={!interactive} value={thread.channel} onChange={(event) => {
        const channel = event.currentTarget.value;
        if (isOption(SIMULATED_CHANNELS, channel)) setThread(emptyThread(channel, ++sequence.current));
      }}>
        {SIMULATED_CHANNELS.map((channel) => <option key={channel} value={channel}>{t[channel]}</option>)}
      </select></label>
      <div className={styles.demoRoster}>
        {thread.channel === "phone" ? <>
          <button type="button" disabled={!interactive || last === "call.ringing" || last === "call.answered"} onClick={() => simulateCall("call.ringing")}>{t.ring}</button>
          <button type="button" disabled={!interactive || last !== "call.ringing"} onClick={() => simulateCall("call.answered")}>{t.answer}</button>
          <button type="button" disabled={!interactive || last !== "call.answered"} onClick={() => simulateCall("call.completed")}>{t.complete}</button>
          <button type="button" disabled={!interactive || last !== "call.ringing"} onClick={() => simulateCall("call.missed")}>{t.miss}</button>
        </> : <>
          <button type="button" disabled={!interactive} onClick={() => simulateMessage("message.received")}>{t.receive}</button>
          <button type="button" disabled={!interactive || last !== "message.received"} onClick={() => simulateMessage("message.replied")}>{t.reply}</button>
        </>}
      </div>
    </div>
    <div aria-live="polite">
      {thread.events.length > 0 ? <ol>{thread.events.map((event) => <li key={event.eventId}>{t[event.kind]}</li>)}</ol> : <p>{t.empty}</p>}
    </div>
  </section>;
}
