import type { Metadata } from "next";
import { renderWebChannel } from "../../web/[channelId]/view";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Framed by the loader script; proxy.ts limits frame-ancestors to the channel's configured origins.
export default async function EmbeddedWebChannel({ params, searchParams }: {
  params: Promise<{ channelId: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const [{ channelId }, { lang }] = await Promise.all([params, searchParams]);
  return renderWebChannel(channelId, lang, true);
}
