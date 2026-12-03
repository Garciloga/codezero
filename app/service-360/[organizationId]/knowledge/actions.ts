"use server";

import { redirect } from "next/navigation";
import { requireService360, service360Route } from "../../../../lib/service360/access";
import { customerField } from "../../../../lib/service360/customers";
import { isOption, isService360Id, LOCALES, type Service360Locale } from "../../../../lib/service360/values";

export async function savePortalArticle(org: string, language: Service360Locale, id: string | null, revision: number | null, form: FormData) {
  const { supabase } = await requireService360(org, "configure");
  const title = customerField(form, "title", 160);
  const body = customerField(form, "body", 4000);
  const lang = isOption(LOCALES, language) ? language : "es";
  let result = "invalid";
  if (title && body && (id === null || (isService360Id(id) && Number.isSafeInteger(revision) && (revision ?? 0) > 0))) {
    const { data, error } = await supabase.rpc("service360_save_portal_article", {
      p_org: org, p_article: id, p_revision: revision, p_title: title, p_body: body, p_published: form.get("published") === "on",
    });
    result = !error && isOption(["saved", "invalid", "conflict"], data) ? data : "failed";
  }
  redirect(`${service360Route(org)}/knowledge?${new URLSearchParams({ lang, result })}`);
}
