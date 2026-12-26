"use client";

import { useState, useSyncExternalStore } from "react";
import { COPY, LANGUAGES } from "../../../lib/service360/copy";
import { createDemoTickets, demoApplyProviderEvent, demoCompany, demoMetrics, demoSetStatus, DEMO_MINUTE } from "../../../lib/service360/demo";
import { isOption, LOCALES, type Service360Locale, STATUS } from "../../../lib/service360/values";
import ProviderSimulation from "./provider-simulation";
import styles from "../workspace.module.css";

const labels = {
  es: ["Demostración · datos ficticios", "Restablecer simulación", "Departamentos", "Agentes", "Supervisores", "Canal", "Conversación simulada", "Evaluación de calidad", "Recomendación de Nara · simulada", "Alertas SLA", "Vencido", "Por vencer", "En plazo", "Resueltos", "Pendientes", "Primera respuesta", "Tiempo de resolución"],
  en: ["Demo · fictional data", "Reset simulation", "Departments", "Agents", "Supervisors", "Channel", "Simulated conversation", "Quality evaluation", "Nara recommendation · simulated", "SLA alerts", "Overdue", "Due soon", "On track", "Resolved", "Backlog", "First response", "Resolution time"],
  pt: ["Demonstração · dados fictícios", "Reiniciar simulação", "Departamentos", "Agentes", "Supervisores", "Canal", "Conversa simulada", "Avaliação de qualidade", "Recomendação da Nara · simulada", "Alertas de SLA", "Vencido", "Próximo do prazo", "No prazo", "Resolvidos", "Pendentes", "Primeira resposta", "Tempo de resolução"],
  fr: ["Démo · données fictives", "Réinitialiser la simulation", "Services", "Agents", "Superviseurs", "Canal", "Conversation simulée", "Évaluation de la qualité", "Recommandation Nara · simulée", "Alertes SLA", "Échu", "Bientôt échu", "Dans les délais", "Résolus", "En attente", "Première réponse", "Délai de résolution"],
} as const;

const subscribe = () => () => {};
const getClientSnapshot = () => true;
const getServerSnapshot = () => false;

export default function DemoWorkspace() {
  const interactive = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const [language, setLanguage] = useState<Service360Locale>("es");
  const [tickets, setTickets] = useState(createDemoTickets);
  const [channel, setChannel] = useState("");
  const [brand, setBrand] = useState("");
  const [selectedId, setSelectedId] = useState(1);
  const [providerRevision, setProviderRevision] = useState(0);
  const t = COPY[language];
  const [demo, reset, departments, agents, supervisors, channelLabel, conversation, quality, recommendation,
    alert, overdue, dueSoon, onTrack, resolved, backlog, firstResponse, resolution] = labels[language];
  const visibleTickets = tickets.filter((ticket) =>
    (channel === "" || ticket.channel === Number(channel)) && (brand === "" || ticket.brand === Number(brand)));
  const selected = visibleTickets.find((ticket) => ticket.id === selectedId) ?? visibleTickets[0];
  const metrics = demoMetrics(visibleTickets);
  const minutes = (value: number | null) => value === null ? "—" : `${value} min`;

  function resetSimulation() {
    setTickets(createDemoTickets());
    setProviderRevision((revision) => revision + 1);
    setSelectedId(1);
    setChannel("");
    setBrand("");
  }

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <p className={styles.demoBanner}>{demo}</p>
    <header className={styles.heading}>
      <h1 translate="no">Garciloga Service 360°</h1>
      <label>{t.language} <select disabled={!interactive} value={language} onChange={(event) => {
        const value = event.currentTarget.value;
        if (isOption(LOCALES, value)) setLanguage(value);
      }}>
        {LOCALES.map((locale) => <option key={locale} value={locale}>{LANGUAGES[locale]}</option>)}
      </select></label>
    </header>
    <section className={styles.panel} aria-labelledby="demo-company">
      <h2 id="demo-company">{demoCompany.name}</h2>
      <div className={styles.demoRoster}>
        <details><summary>{t.brand} · {demoCompany.brands.length}</summary><ul>{demoCompany.brands.map((item) => <li key={item}>{item}</li>)}</ul></details>
        <details><summary>{departments} · {demoCompany.departments.length}</summary><ul>{demoCompany.departments.map((item) => <li key={item}>{item}</li>)}</ul></details>
        <details><summary>{agents} · {demoCompany.agents.length}</summary><ul>{demoCompany.agents.map((name) => <li key={name}>{name}</li>)}</ul></details>
        <details><summary>{supervisors} · {demoCompany.supervisors.length}</summary><ul>{demoCompany.supervisors.map((name) => <li key={name}>{name}</li>)}</ul></details>
      </div>
    </section>
    <ProviderSimulation key={providerRevision} language={language} interactive={interactive} onEvent={(event) => setTickets((current) => demoApplyProviderEvent(current, event))} />
    <dl className={styles.metricGrid}>
      {[[backlog, metrics.backlog], [resolved, metrics.resolved], [alert, metrics.slaAlerts],
        [firstResponse, minutes(metrics.firstResponse)], [resolution, minutes(metrics.resolution)]].map(([label, value]) =>
        <div className={styles.panel} key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className={styles.layout}>
      <section className={styles.panel} aria-labelledby="demo-queue">
        <h2 id="demo-queue">{t.queue}</h2>
        <div className={`${styles.form} ${styles.fields}`}>
          <label>{t.brand}<select disabled={!interactive} value={brand} onChange={(event) => setBrand(event.currentTarget.value)}>
            <option value="">{t.all}</option>
            {demoCompany.brands.map((item, index) => <option key={item} value={index}>{item}</option>)}
          </select></label>
          <label>{channelLabel}<select disabled={!interactive} value={channel} onChange={(event) => setChannel(event.currentTarget.value)}>
            <option value="">{t.all}</option>
            {demoCompany.channels.map((item, index) => <option key={item} value={index}>{item}</option>)}
          </select></label>
          <button type="button" disabled={!interactive} onClick={resetSimulation}>{reset}</button>
        </div>
        {visibleTickets.length ? <ul className={`${styles.tickets} ${styles.demoTickets}`}>
          {visibleTickets.map((ticket) => <li key={ticket.id}>
            <button type="button" disabled={!interactive} onClick={() => setSelectedId(ticket.id)} aria-pressed={selected?.id === ticket.id}>
              <strong>#{ticket.id} · {ticket.subject}</strong>
              <span>{demoCompany.channels[ticket.channel]} · {t[ticket.priority]} · {t[ticket.status]}</span>
            </button>
          </li>)}
        </ul> : <p>{t.empty}</p>}
      </section>
      {selected && <section className={styles.panel} aria-label={t.details}>
        <h2>#{selected.id} · {selected.subject}</h2>
        <p>{[demoCompany.brands[selected.brand], demoCompany.departments[selected.department], selected.agent === null ? t.unassigned : demoCompany.agents[selected.agent]].join(" · ")}</p>
        <div className={styles.form}><label>{t.status}<select disabled={!interactive} value={selected.status} onChange={(event) => {
          const status = event.currentTarget.value;
          if (isOption(STATUS, status)) setTickets((current) =>
            current.map((ticket) => ticket.id === selected.id ? demoSetStatus(ticket, status) : ticket));
        }}>
          {STATUS.map((item) => <option key={item} value={item}>{t[item]}</option>)}
        </select></label></div>
        <h3>{conversation}</h3><p>{selected.conversation}</p>
        <h3>{recommendation}</h3><p>{selected.recommendation}</p>
        <h3>{quality}</h3><p>{selected.quality === null ? "—" : `${selected.quality}/100`}</p>
        <h3>{alert}</h3><p>{selected.resolved !== null
          ? (selected.resolved > selected.deadline ? overdue : onTrack)
          : (selected.deadline <= DEMO_MINUTE ? overdue : selected.deadline <= DEMO_MINUTE + 30 ? dueSoon : onTrack)}</p>
      </section>}
    </div>
  </main>;
}
