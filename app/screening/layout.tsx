import { notFound } from "next/navigation";
import { screeningEnabled } from "../../lib/screening/feature";
import { screeningContext } from "../../lib/screening/server";

// Operators only: module role + 'screening' license (screening_my_roles), or legacy owner/admin.
// External clients use /portal-verificaciones and candidates their private link; neither enters here.
export default async function ScreeningLayout({ children }: { children: React.ReactNode }) {
  if (!screeningEnabled()) notFound();
  const { roles } = await screeningContext();
  if (!roles.length) notFound();
  return children;
}
