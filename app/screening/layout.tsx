import { notFound, redirect } from "next/navigation";
import { screeningEnabled } from "../../lib/screening/feature";
import { createServerSupabase } from "../../lib/supabase-server";

// Screening files are visible only to active owner/admin (RLS: screening_is_admin).
export default async function ScreeningLayout({ children }: { children: React.ReactNode }) {
  if (!screeningEnabled()) notFound();
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await supabase.from("organization_memberships").select("organization_id")
    .eq("user_id", user.id).eq("active", true).in("role", ["owner", "admin"]).limit(1);
  if (!data?.length) notFound();
  return children;
}
