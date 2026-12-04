"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { isOption, isService360Id, LOCALES, type Service360Locale } from "../../../../lib/service360/values";

export async function completeTraining(org: string, language: Service360Locale, ticket: string, criterion: string) {
  const { supabase } = await requireService360(org, "write");
  let result = "invalid";
  if (isService360Id(ticket) && isOption(["clarity", "resolution", "protocol"], criterion)) {
    const { data, error } = await supabase.rpc("service360_complete_training", {
      p_org: org, p_ticket: ticket, p_version: 1, p_criterion: criterion,
    });
    result = !error && data === true ? "saved" : "failed";
  }
  const lang = isOption(LOCALES, language) ? language : "es";
  redirect(`${service360Route(org)}/training?${new URLSearchParams({ lang, result })}`);
}
