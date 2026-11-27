import LocalizedContent from "../components/localization/server";
import type { ReactNode } from "react";
import "@fontsource/jetbrains-mono/latin-500.css";
import "./public-mobile-a-20261118.css";
import "./public-wide.css";
import "./public-mercury.css";
import PublicHeader from "../components/public-header";
import PublicFooter from "../components/public-footer";
import { PublicSurface } from "../components/workspace-surface";
import { getServerUser } from "../../lib/supabase-server";

export default async function PublicLayout({ children }: { children: ReactNode }) {
  const { data: { user }, error } = await getServerUser();
  return <LocalizedContent><PublicSurface
    header={<PublicHeader authenticated={!error && user !== null} />}
    footer={<PublicFooter />}
  >
    {children}
  </PublicSurface></LocalizedContent>;
}



