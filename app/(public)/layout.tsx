import LocalizedContent from "../components/localization/server";
import type { ReactNode } from "react";
import "@fontsource/jetbrains-mono/latin-500.css";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import { createServerSupabase, getServerUser } from "../../lib/supabase-server";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerSupabase();
  const { data: { user }, error } = await getServerUser();
  return <LocalizedContent><div className="public-site">
    <PublicHeader authenticated={!error && user !== null} />
    {children}
    <PublicFooter/>
  </div></LocalizedContent>;
}



