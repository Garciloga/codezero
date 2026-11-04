import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ClientDemoExperience from "../../../components/client-demo-experience";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "PRISMA 2.0 · QA sintética",
  robots: { index: false, follow: false },
  other: { referrer: "no-referrer" },
};
/** Disposable browser fixture: only on Vercel Preview or local development.
 * No real customer data, signed links, elevated permissions or database actions.
 * Production MUST return 404 even when the route exists in the build.
 */
export default function PrismaTwoPreviewFixture() {
  if (process.env.VERCEL_ENV !== "preview" && process.env.NODE_ENV !== "development") notFound();
  return <ClientDemoExperience focus="prisma" guided={false}/>;
}
