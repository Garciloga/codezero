"use server";

import { redirect } from "next/navigation";
import { localeContext } from "../../../lib/localization/server";
import { isService360Id } from "../../../lib/service360/values";

export async function ratePortalRequest(ticket: string, form: FormData) {
  const { supabase, user } = await localeContext();
  if (!user) redirect("/login?next=%2Fservice-360%2Fportal");
  const score = form.get("score");
  if (!isService360Id(ticket) || typeof score !== "string" || !/^[1-5]$/.test(score)) {
    redirect("/service-360/portal?rating=invalid");
  }
  const { data, error } = await supabase.rpc("service360_submit_satisfaction", {
    p_ticket: ticket, p_score: Number(score),
  });
  redirect(`/service-360/portal?rating=${!error && data === "saved" ? "saved" : "invalid"}`);
}
