import { COMMERCIAL_CATALOG, COMMERCIAL_CATALOG_VERSION, sellableNow } from "../../../../lib/commercial-catalog.ts";
import { serverReadiness } from "../../../../lib/commercial-billing-server";
export const dynamic = "force-dynamic";
/** Catálogo público: sin IDs de Stripe ni datos de clientes. */
export async function GET() {
  const ready = serverReadiness();
  return Response.json({ version: COMMERCIAL_CATALOG_VERSION, items: COMMERCIAL_CATALOG.map(x => ({
    key: x.key, product: x.product, kind: x.kind, name: x.name, billing: x.billing, priceCents: x.priceCents, currency: x.currency,
    seatBased: x.seatBased, minSeats: x.minSeats, maxSeats: x.maxSeats, requiresBase: x.requiresBase, excludes: x.excludes,
    includedIn: x.includedIn, entitlements: x.entitlements, flow: x.flow, availableNow: sellableNow(x, ready) })) },
    { headers: { "Cache-Control": "public, max-age=300" } });
}
