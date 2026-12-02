import "server-only";
import { notFound, redirect } from "next/navigation";
import { localeContext } from "../localization/server";

export const service360Route = (organizationId: string) => `/service-360/${organizationId}`;

export function isService360Id(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export async function requireService360(organizationId: string, permission: "read" | "write" | "supervise" | "configure") {
  if (!isService360Id(organizationId)) notFound();
  const { supabase, user, locale } = await localeContext();
  if (!user) redirect("/login");
  const { data, error } = await supabase.rpc("service360_access", { p_org: organizationId });
  if (error) throw new Error("SERVICE360_ACCESS_UNAVAILABLE");
  if (data?.[permission] !== true) notFound();
  return { supabase, locale, userId: user.id, canWrite: data.write === true, canConfigure: data.configure === true, canSupervise: data.supervise === true };
}
