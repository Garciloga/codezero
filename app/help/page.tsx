import PublicHeader from '../components/public-header';
import {translatedMetadata} from '../../lib/localization/metadata';
import {publicMetadata} from '../../lib/public-metadata';
export async function generateMetadata(){return translatedMetadata(publicMetadata('Centro de ayuda','Respuestas sobre aprendizaje, equipos y privacidad.','/help'));}
import { serverTranslator } from "../../lib/localization/server";
import LocalizedContent from "../components/localization/server";
import PublicLink from '../components/public-link';
import NaraAssistant from "../components/nara-assistant";
import NaraKnowledgeChat from "../components/nara-knowledge-chat";
import naraStyles from "./help-nara.module.css";
import {supportContact} from "../../lib/support-contact.mjs";
import {naraCareerEnabled} from "../../lib/nara-career/router";
import {naraCareerCopy} from "../../lib/localization/nara-career";
import {localeContext} from "../../lib/localization/server";
import {filterNaraApprovedFaqs} from "../../lib/nara-knowledge-gate.mjs";
import {normalizeNaraTicketStatuses} from "../../lib/nara-ticket-status.mjs";
import {getNaraVerifiedSupportTopics} from "../../lib/nara-verified-support-topics.mjs";
import { createServerSupabase, getServerUser } from "../../lib/supabase-server";
import '../design-system/tokens.css';
import '../design-system/public-components.css';

type PageProps = { searchParams: Promise<{ q?: string; feedback?: string; nara?: string }> };

const categories = [
  "Equipos y compañías", "Rutas por puesto y casos", "Comunidad y mentoría", "Práctica ejecutable", "Portafolio y privacidad",
  "Cuenta y acceso",
  "Aprendizaje y progreso",
  "Ejercicios y exámenes",
  "Planes y facturación",
  "Tutor IA",
  "Certificados",
  "Privacidad y datos",
  "Problemas técnicos",
];

export default async function HelpPage({ searchParams }: PageProps) {
  // Nara 0.2 is opt-in. Production keeps the existing FAQs and ticketing until release certification.
  const naraEnabled = process.env.GARCILOGA_NARA_ENABLED === '1' && process.env.NEXT_PUBLIC_NARA_02_ENABLED === 'true';
  // Nara knowledge chat (literal, cited excerpts of public pages). Same gate as its API route.
  const naraKnowledgeEnabled = process.env.GARCILOGA_NARA_ENABLED === '1' && process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED === '1';
  const { q = "", feedback, nara } = await searchParams;
  // A question typed in the Support launcher (?nara=) is asked once by Nara on arrival.
  const naraQuestion = typeof nara === "string" ? nara.trim().slice(0, 280) : "";
  const contact = supportContact();
  const query = q.trim();
  const supabase = await createServerSupabase();
  const { data: { user } } = await getServerUser();
  const ticketHref = user ? "/help/tickets" : "/login?next=%2Fhelp%2Ftickets";

  const t = await serverTranslator();
  const {locale} = await localeContext();
  const request = supabase
    .from("support_faqs")
    .select("id,slug,question,answer,category,keywords,sort_order")
    .eq("status","published")
    .order("sort_order");

  const { data: sourceFaqs } = await request;
  // Nara has a separate, fail-closed editorial gate: only explicitly verified content is shown in her answers.
  const naraApprovedFaqs = filterNaraApprovedFaqs(sourceFaqs ?? []);
  // Only fetch own minimal ticket metadata under the caller's Supabase session and RLS.
  // Never use the admin/service-role client or return subjects and message bodies.
  const latestOwnedCases = user
    ? await supabase.from("support_tickets")
        .select("id,status").eq("user_id",user.id)
        .order("updated_at",{ascending:false}).limit(3)
    : null;
  const recentTicketStatuses = normalizeNaraTicketStatuses(latestOwnedCases?.data ?? []);
  const recentTicketStatusesUnavailable = Boolean(user && latestOwnedCases?.error);
  const normalizeSearch = (value: string) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const faqs = (sourceFaqs ?? []).filter(faq => {
    const text = normalizeSearch([faq.question, faq.answer, faq.category, t(faq.question), t(faq.answer), t(faq.category), ...(faq.keywords ?? [])].join(" "));
    return terms.every(term => text.includes(term));
  });
  const byCategory = new Map<string, typeof faqs>();
  for (const category of categories) {
    byCategory.set(category, (faqs ?? []).filter((faq) => faq.category === category));
  }

  return (
    <LocalizedContent><div className="public-site">{!user&&<PublicHeader authenticated={false}/>}<main className="wrap gds-page">
      {naraKnowledgeEnabled ? <>
        <section id="nara-conocimiento" className={naraStyles.hero} aria-labelledby="help-hero-title">
          <p className={naraStyles.eyebrow}>CENTRO DE AYUDA</p>
          <h1 id="help-hero-title">¿En qué te ayudamos hoy?</h1>
          <p className={naraStyles.lead}>Pregúntale a Nara. Responde al momento con la página de Garciloga que lo explica, sin abrir un ticket.</p>
          <NaraKnowledgeChat authenticated={Boolean(user)} loginHref="/login?next=%2Fhelp" initialQuestion={naraQuestion} ticketHref={ticketHref}/>
        </section>

        <section className={naraStyles.people} aria-labelledby="help-people-title">
          <div className={naraStyles.peopleHead}>
            <h2 id="help-people-title">Si prefieres hablar con una persona</h2>
            {user ? <PublicLink href="/help/tickets">Mis tickets</PublicLink> : null}
          </div>
          <div className={naraStyles.channels}>
            {contact.whatsappHref && <a className={naraStyles.channel} href={contact.whatsappHref} target="_blank" rel="noopener noreferrer">
              <span className={`${naraStyles.icon} ${naraStyles.whatsapp}`}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4.2A8 8 0 1 1 20 11.5Z"/></svg></span>
              <span className={naraStyles.copy}><strong>WhatsApp</strong><span>Escríbenos por WhatsApp Business</span></span>
            </a>}
            {contact.emailHref && <a className={naraStyles.channel} href={contact.emailHref}>
              <span className={`${naraStyles.icon} ${naraStyles.email}`}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg></span>
              <span className={naraStyles.copy}><strong>Correo</strong><span translate="no">{contact.email}</span></span>
            </a>}
            <PublicLink className={naraStyles.channel} href={ticketHref}>
              <span className={`${naraStyles.icon} ${naraStyles.ticket}`}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v5a2 2 0 0 0 0 4v5H4v-5a2 2 0 0 0 0-4V5Z"/></svg></span>
              <span className={naraStyles.copy}><strong>Abrir ticket</strong><span>Para problemas con tu cuenta o pagos</span></span>
            </PublicLink>
          </div>
        </section>
      </> : <>
      <header className="gds-block gds-page-intro public-section gds-intro-row">
        <div className="gx-heading">
          <p className="gx-eyebrow">GARCILOGA SUPPORT</p><h1>Centro de ayuda</h1>
          <p className="muted">Busca una respuesta. Si no la encuentras, puedes enviar una sugerencia o abrir un ticket.</p>
        </div>
        <div className="public-actions">
          {user ? <PublicLink className="btn secondary" href="/help/tickets">Mis tickets</PublicLink> : null}
          <PublicLink className="btn secondary" href="/">Inicio</PublicLink>
        </div>
      </header>
      </>}

      <section className="gds-block card"><h2>Conoce tu suite Garciloga</h2><p>Academia, Prisma, inteligencia de competencias, desarrollo de equipos, Talent y analítica trabajan conectados según tu plan y permisos.</p><div className="public-actions"><PublicLink className="btn secondary" href="/overview">Ver la suite</PublicLink><PublicLink className="btn secondary" href="/como-funciona">Cómo funciona</PublicLink><PublicLink className="btn secondary" href="/soluciones">Explorar módulos</PublicLink></div></section><section className="card"><h2>Garciloga en Android</h2><p>Consulta la versión web instalable y las APK beta, con versiones y requisitos actualizados en Descargas. Google Play e iOS se anuncian por separado.</p><PublicLink className="btn secondary" href="/descargas">Descargas e instrucciones</PublicLink></section><section className="card" data-help-welcome-guide><h2>Tus primeros pasos</h2><p>Vuelve a abrir la guía de bienvenida en cualquier momento. Ocultarla del inicio no borra tu avance ni tu objetivo.</p><PublicLink className="btn secondary" href="/inicio?vista=alumno&guia=bienvenida">Abrir guía de bienvenida</PublicLink> <PublicLink className="btn secondary" href="/primeros-pasos">Mi recorrido inicial</PublicLink></section><section className="card"><h2>Guía para responsables de equipos</h2><p>Asignación desde el perfil, competencias, proyectos y preguntas frecuentes con procedimiento ilustrado.</p><PublicLink className="btn secondary" href="/guides/companies">Abrir guía para empresas</PublicLink></section>

      <section className="gds-block card">
        <form action="/help" method="get" style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          <label htmlFor="help-search" style={{position:"absolute",left:"-9999px"}}>Buscar en ayuda</label>
          <input
            id="help-search"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Ej. no recibo correo, examen, Tutor IA..."
            style={{flex:"1 1 320px",padding:12,borderRadius:10,border:"1px solid #d8dee8"}}
          />
          <button className="btn" type="submit">Buscar</button>
          {query ? <PublicLink className="btn secondary" href="/help">Limpiar</PublicLink> : null}
        </form>
        {query && (
          <p className="muted" style={{marginBottom:0}}>
            {(faqs ?? []).length} resultado(s) para “<span translate="no">{query}</span>”.
          </p>
        )}
        {feedback === "1" && <p role="status"><b>Gracias. Tu respuesta nos ayuda a mejorar el Centro de ayuda.</b></p>}
      </section>

      {naraEnabled && <NaraAssistant key={user?.id ?? 'anonymous'} userId={user?.id ?? null}
        ticketStatuses={recentTicketStatuses} ticketStatusesUnavailable={recentTicketStatusesUnavailable}
        career={user&&naraCareerEnabled()?{href:'/nara/desarrollo',support:naraCareerCopy(locale).modeSupport,development:naraCareerCopy(locale).modeCareer}:null}
        faqs={naraApprovedFaqs.map(faq => ({
        question:String(faq.question ?? ""), answer:String(faq.answer ?? ""),
        category:String(faq.category ?? ""), keywords:Array.isArray(faq.keywords) ? faq.keywords.filter((item): item is string => typeof item === "string") : []
      })).concat(getNaraVerifiedSupportTopics())} />}

      {!query && (
        <section style={{marginTop:24}}>
          <h2>Categorías</h2>
          <div className="grid grid4">
            {categories.map((category) => {
              const count = byCategory.get(category)?.length ?? 0;
              if (!count) return null;
              return (
                <a className="card" key={category} href={"#"+category.toLowerCase().replaceAll(" ","-")}>
                  <b>{category}</b>
                  <p className="muted" style={{marginBottom:0}}>{count===1?"1 respuesta":`${count} respuestas`}</p>
                </a>
              );
            })}
          </div>
        </section>
      )}

      <section style={{marginTop:28,display:"grid",gap:24}}>
        {(query ? [["Resultados", faqs ?? []] as const] : Array.from(byCategory.entries()))
          .filter(([,items]) => (items?.length ?? 0) > 0)
          .map(([category,items]) => (
            <div key={category} id={category.toLowerCase().replaceAll(" ","-")}>
              <h2>{category}</h2>
              <div style={{display:"grid",gap:12}}>
                {(items ?? []).map((faq) => (
                  <details className="card" key={faq.id}>
                    <summary style={{cursor:"pointer",fontWeight:700,fontSize:18}}>{faq.question}</summary>
                    <p style={{lineHeight:1.7}}>{faq.answer}</p>
                    {user ? (
                      <form action="/api/support/feedback" method="post" style={{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
                        <input type="hidden" name="faq_id" value={faq.id} />
                        <input type="hidden" name="query_text" value={query} />
                        <span className="muted">¿Te ayudó?</span>
                        <button className="btn secondary" name="helpful" value="true" type="submit">Sí</button>
                        <button className="btn secondary" name="helpful" value="false" type="submit">No</button>
                      </form>
                    ) : (
                      <p className="muted" style={{fontSize:13}}>Inicia sesión para valorar esta respuesta o abrir un ticket.</p>
                    )}
                  </details>
                ))}
              </div>
            </div>
          ))}
      </section>

      <section className="gds-block card">
        <h2>¿No encontraste la respuesta?</h2>
        <p className="muted">El soporte está integrado dentro de Garciloga.{naraKnowledgeEnabled ? " Antes de abrir un ticket, pregúntale a Nara: responde al momento con la página de Garciloga que lo explica." : ""}</p>
        <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
          {naraKnowledgeEnabled && <PublicLink className="btn" href="#nara-conocimiento">Pregúntale a Nara</PublicLink>}
          {user ? (
            <>
              <PublicLink className="btn" href={"/help/tickets"+(query ? "?q="+encodeURIComponent(query) : "")}>Abrir ticket</PublicLink>
              <PublicLink className="btn secondary" href="/help/suggestions">Enviar sugerencia</PublicLink>
            </>
          ) : (
            <PublicLink className="btn" href="/login">Iniciar sesión</PublicLink>
          )}
        </div>
      </section>
    </main><footer className="public-footer"><PublicLink href="/news">Novedades</PublicLink> · <PublicLink href="/privacy">Privacidad</PublicLink></footer></div></LocalizedContent>
  );
}



