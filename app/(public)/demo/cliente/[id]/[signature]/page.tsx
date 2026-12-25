import LocalizedServer from "../../../../../components/localization/server";
import {localeContext} from "../../../../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../../../../lib/localization/shared";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminSupabase } from "../../../../../../lib/admin";
import { validateClientDemoLink } from "../../../../../../lib/client-demo-links";
import ClientDemoExperience from "../../../../../components/client-demo-experience";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "PRISMA Enterprise Experience · Garciloga",
  description: "Demostración empresarial privada con organigrama, líderes, competencias, decisiones y evolución ficticia de Garciloga.",
  robots: { index: false, follow: false },
  other: { referrer: "no-referrer" },
};

export default async function SharedClientDemo({ params, searchParams }: {
  params: Promise<{ id: string; signature: string }>;
  searchParams: Promise<{ focus?: string; modo?: string }>;
}) {
  const {locale}=await localeContext();
  const { id, signature } = await params;
  const options = await searchParams;
  // Parameters change presentation only, never access: authorization remains the signed, revocable link.
  const focus = ["prisma","liderazgo","suite","talent","academia","individual"].includes(options?.focus ?? "") ? options.focus : "prisma";
  const guided = options?.modo === "guiado";
  if (!validateClientDemoLink(id, signature)) notFound();
  const { data, error } = await createAdminSupabase()
    .rpc("claim_client_demo_visit", { p_id: id })
    .maybeSingle();
  const visit = data as { link_label: string; link_expires_at: string } | null;
  if (error || !visit) notFound();
  return <LocalizedServer><div>
    <section role="note" style={{background:"#0c3d32",color:"#e9fff4",padding:"12px 22px",textAlign:"center",fontSize:13}}>
      <strong>Recorrido de demostración</strong> · <span translate="no">{visit.link_label}</span> · Disponible hasta {new Date(visit.link_expires_at).toLocaleString(LANGUAGE_TAGS[locale],{dateStyle:"medium",timeStyle:"short",timeZone:"America/Mexico_City"})} (CDMX)
      <span style={{display:"block",fontSize:12,opacity:.85}}>Datos y operaciones simulados. No es una cuenta real ni genera cobros.</span>
    </section>
    <ClientDemoExperience focus={focus} guided={guided}/>
  </div></LocalizedServer>;
}
