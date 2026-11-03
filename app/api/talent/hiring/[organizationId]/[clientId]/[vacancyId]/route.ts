import { NextRequest, NextResponse } from 'next/server';
import { hiringCall } from '../../../../../../../lib/talent/hiring/server';
import { parseCommand } from '../../../../../../../lib/talent/hiring/input';
export const dynamic = 'force-dynamic';
type Context = {
  params: Promise<{
    organizationId: string;
    clientId: string;
    vacancyId: string;
  }>;
};
const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
function failure(e: unknown) {
  const code =
    e instanceof Error && e.message.startsWith('TALENT_')
      ? e.message
      : 'TALENT_INVALID_INPUT';
  return NextResponse.json(
    { error: code },
    {
      status: code.includes('CONFLICT')
        ? 409
        : code === 'TALENT_FORBIDDEN'
          ? 403
          : code === 'TALENT_DISABLED' || code === 'TALENT_NOT_FOUND'
            ? 404
            : 400,
      headers,
    },
  );
}
export async function GET(req: NextRequest, ctx: Context) {
  try {
    const p = await ctx.params;
    const exporting = req.nextUrl.searchParams.get('export') === '1';
    const data = await hiringCall(
      p.organizationId,
      p.clientId,
      p.vacancyId,
      exporting ? 'export' : 'read',
    );
    return NextResponse.json(data, {
      headers: {
        ...headers,
        ...(exporting
          ? { 'Content-Disposition': 'attachment; filename="hiring-room.json"' }
          : {}),
      },
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: NextRequest, ctx: Context) {
  try {
    if (req.headers.get('origin') !== req.nextUrl.origin)
      throw Error('TALENT_FORBIDDEN');
    if (!req.headers.get('content-type')?.startsWith('application/json'))
      throw Error('TALENT_INVALID_INPUT');
    const reader = req.body?.getReader();
    if (!reader) throw Error('TALENT_INVALID_INPUT');
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 64000) {
        await reader.cancel();
        throw Error('TALENT_INVALID_INPUT');
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    const raw = new TextDecoder().decode(bytes);
    const { action, input } = parseCommand(JSON.parse(raw));
    const p = await ctx.params;
    return NextResponse.json(
      await hiringCall(
        p.organizationId,
        p.clientId,
        p.vacancyId,
        action,
        input,
      ),
      { headers },
    );
  } catch (e) {
    return failure(e);
  }
}
