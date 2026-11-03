import { NextRequest, NextResponse } from 'next/server';
import { hiringCall } from '../../../../../../../lib/talent/hiring/server';
import { uuid } from '../../../../../../../lib/talent/hiring/input';
export const dynamic = 'force-dynamic';
type Context = {
  params: Promise<{ organizationId: string; clientId: string }>;
};
const sentinel = '00000000-0000-4000-8000-000000000000';
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
function failure(e: unknown) {
  const code =
    e instanceof Error && /^TALENT_[A-Z_]+$/.test(e.message)
      ? e.message
      : 'TALENT_INVALID_INPUT';
  return NextResponse.json(
    { error: code },
    {
      status:
        code === 'TALENT_DISABLED'
          ? 404
          : code === 'TALENT_FORBIDDEN'
            ? 403
            : 400,
      headers,
    },
  );
}
export async function GET(_req: NextRequest, ctx: Context) {
  try {
    const p = await ctx.params;
    return NextResponse.json(
      await hiringCall(
        p.organizationId,
        p.clientId,
        sentinel,
        'integration_events',
      ),
      { headers },
    );
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: NextRequest, ctx: Context) {
  try {
    if (req.headers.get('origin') !== req.nextUrl.origin)
      throw Error('TALENT_FORBIDDEN');
    const raw = await req.text();
    if (raw.length > 2000) throw Error('TALENT_INVALID_INPUT');
    const body = JSON.parse(raw);
    if (
      !uuid(body.eventId) ||
      typeof body.deliveryReference !== 'string' ||
      body.deliveryReference.length < 1 ||
      body.deliveryReference.length > 500
    )
      throw Error('TALENT_INVALID_INPUT');
    const p = await ctx.params;
    return NextResponse.json(
      await hiringCall(
        p.organizationId,
        p.clientId,
        sentinel,
        'integration_ack',
        { eventId: body.eventId, deliveryReference: body.deliveryReference },
      ),
      { headers },
    );
  } catch (e) {
    return failure(e);
  }
}
