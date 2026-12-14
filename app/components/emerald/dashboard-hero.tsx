import Link from "next/link";
import "./emerald.css";

type Locale = "es" | "en" | "pt" | "fr";
const copy = {
  es: {eyebrow: "Bienvenida a Garciloga", title: ["Tu hub de ", "talento"], sub: "Gestiona personas, desempeño y operación de forma simple y estratégica.", hello: "Hola", naraTitle: "Nara IA", naraBadge: "IA para RRHH", naraText: "Tu copiloto de talento. Resuelve dudas de uso de Garciloga con guías verificadas.", ask: "Pregúntale a Nara…"},
  en: {eyebrow: "Welcome to Garciloga", title: ["Your talent ", "hub"], sub: "Manage people, performance and operations simply and strategically.", hello: "Hello", naraTitle: "Nara AI", naraBadge: "AI for HR", naraText: "Your talent copilot. Get answers about Garciloga from verified guides.", ask: "Ask Nara…"},
  pt: {eyebrow: "Boas-vindas à Garciloga", title: ["Seu hub de ", "talentos"], sub: "Gerencie pessoas, desempenho e operação de forma simples e estratégica.", hello: "Olá", naraTitle: "Nara IA", naraBadge: "IA para RH", naraText: "Sua copiloto de talentos. Tire dúvidas sobre a Garciloga com guias verificados.", ask: "Pergunte à Nara…"},
  fr: {eyebrow: "Bienvenue sur Garciloga", title: ["Votre hub ", "talents"], sub: "Gérez les personnes, la performance et les opérations simplement.", hello: "Bonjour", naraTitle: "Nara IA", naraBadge: "IA RH", naraText: "Votre copilote talents. Réponses sur Garciloga à partir de guides vérifiés.", ask: "Demander à Nara…"},
} as const;

/** Desktop welcome header (Emerald Premium 2.0). Presentation only: name and
 * date come from the already-authenticated page; nothing here is invented. */
export function DashboardHero({name, dateLabel, locale}: {name: string; dateLabel: string; locale: Locale}) {
  const t = copy[locale] ?? copy.es;
  return <header className="ep2-hero" data-ep2="hero">
    <svg className="ep2-hero-watermark" viewBox="0 0 100 100" aria-hidden="true"><image href="/brand-g.svg" width="100" height="100"/></svg>
    <p className="ep2-hero-eyebrow">{t.eyebrow}</p>
    <h1>{t.title[0]}<em>{t.title[1]}</em></h1>
    <p className="ep2-hero-sub">{t.sub}</p>
    <p className="ep2-hero-meta"><span>{t.hello}, <b translate="no">{name}</b></span><span aria-hidden="true">·</span><time>{dateLabel}</time></p>
  </header>;
}

/** Nara entry card. Rendered only when a Nara surface is enabled by env flags. */
export function NaraCard({locale}: {locale: Locale}) {
  const knowledge = process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED === "1";
  const nara = process.env.NEXT_PUBLIC_NARA_02_ENABLED === "true";
  if (!knowledge && !nara) return null;
  const t = copy[locale] ?? copy.es;
  return <section className="ep2-nara" aria-labelledby="ep2-nara-title" data-ep2="nara">
    <div className="ep2-nara-head">
      <img src="/nara-avatar-face.jpg" alt="" width={40} height={40}/>
      <h2 id="ep2-nara-title">{t.naraTitle}</h2>
      <span className="ep2-nara-badge">{t.naraBadge}</span>
    </div>
    <p>{t.naraText}</p>
    <Link prefetch={false} className="ep2-nara-ask" href={knowledge ? "/help#nara-conocimiento" : "/help#nara"}>
      <span>{t.ask}</span><b aria-hidden="true">➤</b>
    </Link>
  </section>;
}
