import Link from "next/link";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { COPY } from "../../../../lib/service360/copy";
import { licenseSummary, SERVICE360_MODULES, type Service360License, type Service360Module } from "../../../../lib/service360/licensing";
import { isOption, LOCALES, type Service360Locale } from "../../../../lib/service360/values";
import styles from "../../workspace.module.css";

type Overview = {
  entitlement: { active: boolean; suspended: boolean; validUntil: string; seatLimit: number } | null;
  assignedSeats: number; modules: Service360Module[];
  limits: Service360License["limits"]; usage: Service360License["usage"]; periodStart: string;
};

const COPY_LICENSE: Record<Service360Locale, {
  title: string; status: string; active: string; suspended: string; expired: string; none: string; validUntil: string;
  seats: string; unlimitedSeats: string; modules: string; usage: string; unlimited: string; warning: string; note: string;
  metric: Record<"monthly_conversations" | "voice_minutes", string>; module: Record<Service360Module, string>;
}> = {
  es: { title: "Licencia de Service 360°", status: "Estado", active: "Activa", suspended: "Suspendida", expired: "Vencida", none: "Sin licencia registrada", validUntil: "Vigente hasta", seats: "Asientos asignados", unlimitedSeats: "sin límite por asiento", modules: "Módulos incluidos", usage: "Consumo del mes", unlimited: "Sin límite", warning: "Uso igual o mayor al 80 % del límite", note: "Los precios, la facturación y los cambios de plan se gestionan desde el área comercial de Garciloga. Esta vista es de solo lectura.",
    metric: { monthly_conversations: "Conversaciones nuevas", voice_minutes: "Minutos de llamada registrados" },
    module: { inbox: "Bandeja", whatsapp: "WhatsApp", email: "Correo", voice: "Telefonía", web_chat: "Chat web", omnichannel_api: "API de canales", nara: "Nara", analytics: "Indicadores", quality: "Calidad", workforce: "Workforce" } },
  en: { title: "Service 360° license", status: "Status", active: "Active", suspended: "Suspended", expired: "Expired", none: "No license on record", validUntil: "Valid until", seats: "Assigned seats", unlimitedSeats: "not seat-limited", modules: "Included modules", usage: "This month's usage", unlimited: "Unlimited", warning: "Usage at or above 80% of the limit", note: "Prices, billing and plan changes are handled by Garciloga's commercial area. This view is read-only.",
    metric: { monthly_conversations: "New conversations", voice_minutes: "Recorded call minutes" },
    module: { inbox: "Inbox", whatsapp: "WhatsApp", email: "Email", voice: "Voice", web_chat: "Web chat", omnichannel_api: "Channel API", nara: "Nara", analytics: "Indicators", quality: "Quality", workforce: "Workforce" } },
  pt: { title: "Licença do Service 360°", status: "Status", active: "Ativa", suspended: "Suspensa", expired: "Vencida", none: "Nenhuma licença registrada", validUntil: "Válida até", seats: "Assentos atribuídos", unlimitedSeats: "sem limite por assento", modules: "Módulos incluídos", usage: "Consumo do mês", unlimited: "Sem limite", warning: "Uso igual ou acima de 80% do limite", note: "Preços, faturamento e mudanças de plano são geridos pela área comercial da Garciloga. Esta visualização é somente leitura.",
    metric: { monthly_conversations: "Novas conversas", voice_minutes: "Minutos de chamada registrados" },
    module: { inbox: "Caixa de entrada", whatsapp: "WhatsApp", email: "E-mail", voice: "Telefonia", web_chat: "Chat web", omnichannel_api: "API de canais", nara: "Nara", analytics: "Indicadores", quality: "Qualidade", workforce: "Workforce" } },
  fr: { title: "Licence Service 360°", status: "Statut", active: "Active", suspended: "Suspendue", expired: "Expirée", none: "Aucune licence enregistrée", validUntil: "Valide jusqu'au", seats: "Sièges attribués", unlimitedSeats: "sans limite de sièges", modules: "Modules inclus", usage: "Consommation du mois", unlimited: "Illimité", warning: "Utilisation égale ou supérieure à 80 % de la limite", note: "Les prix, la facturation et les changements de plan sont gérés par l'équipe commerciale de Garciloga. Cette vue est en lecture seule.",
    metric: { monthly_conversations: "Nouvelles conversations", voice_minutes: "Minutes d'appel enregistrées" },
    module: { inbox: "Boîte de réception", whatsapp: "WhatsApp", email: "E-mail", voice: "Téléphonie", web_chat: "Chat web", omnichannel_api: "API des canaux", nara: "Nara", analytics: "Indicateurs", quality: "Qualité", workforce: "Workforce" } },
};

export default async function LicensePage({ params, searchParams }: {
  params: Promise<{ organizationId: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const [{ organizationId: org }, query] = await Promise.all([params, searchParams]);
  const { supabase, locale } = await requireService360(org, "configure");
  const language = isOption(LOCALES, query.lang) ? query.lang : locale;
  const t = COPY_LICENSE[language];
  const { data, error } = await supabase.rpc("service360_license_overview", { p_org: org });
  if (error || !data) throw new Error("SERVICE360_LICENSE_UNAVAILABLE");
  const overview = data as Overview;
  const entitlement = overview.entitlement;
  const status = !entitlement ? t.none : entitlement.suspended ? t.suspended : entitlement.active ? t.active : t.expired;
  const summary = licenseSummary({ status: entitlement?.active ? "active" : "suspended", modules: overview.modules,
    seats: entitlement?.seatLimit ?? 0, assignedSeats: overview.assignedSeats, limits: overview.limits, usage: overview.usage });
  const number = new Intl.NumberFormat(language);
  const date = new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" });
  const metrics = ["monthly_conversations", "voice_minutes"] as const;

  return <main className={`wrap ${styles.workspace}`} lang={language}>
    <header className={styles.heading}>
      <h1>{t.title}</h1>
      <Link href={`${service360Route(org)}?lang=${language}`}>{COPY[language].queue}</Link>
    </header>
    <section className={styles.panel} aria-label={t.status}>
      <h2>{t.status} · {status}</h2>
      {entitlement && <p>{t.validUntil} <time dateTime={entitlement.validUntil}>{date.format(new Date(entitlement.validUntil))}</time></p>}
      {entitlement && <p>{t.seats} · {entitlement.seatLimit > 0
        ? `${number.format(overview.assignedSeats)} / ${number.format(entitlement.seatLimit)}` : t.unlimitedSeats}</p>}
    </section>
    <section className={styles.panel} aria-label={t.modules}>
      <h2>{t.modules}</h2>
      <ul>{SERVICE360_MODULES.filter((item) => overview.modules.includes(item)).map((item) => <li key={item}>{t.module[item]}</li>)}</ul>
    </section>
    <section className={styles.panel} aria-label={t.usage}>
      <h2>{t.usage}</h2>
      <div className={styles.metricGrid}>{metrics.map((metric) => {
        const limit = overview.limits[metric];
        const used = overview.usage[metric] ?? 0;
        const warn = summary.warnings.includes(metric);
        return <div className={styles.panel} key={metric}>
          <h3>{t.metric[metric]}</h3>
          <p>{number.format(used)} / {limit === undefined ? t.unlimited : number.format(limit)}</p>
          {limit !== undefined && limit > 0 && <progress max={limit} value={Math.min(used, limit)} aria-label={t.metric[metric]} />}
          {warn && <p role="status">{t.warning}</p>}
        </div>;
      })}</div>
    </section>
    <p>{t.note}</p>
  </main>;
}
