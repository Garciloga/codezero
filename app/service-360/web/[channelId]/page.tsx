import type { Metadata } from "next";
import { renderWebChannel } from "./view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default async function WebChannel({ params, searchParams }: {
  params: Promise<{ channelId: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const [{ channelId }, { lang }] = await Promise.all([params, searchParams]);
  return renderWebChannel(channelId, lang, false);
}
