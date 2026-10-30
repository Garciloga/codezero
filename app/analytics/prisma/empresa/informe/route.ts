import {exportMonthlyReport, prismaAnalyticsEnabled} from '../../../../../lib/detroid/prisma-analytics-server';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {analyticsParams} from '../../params';
export const dynamic = 'force-dynamic';
const headers = {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff'};
export async function GET(req: Request) {
  if (!prismaAnalyticsEnabled()) return new Response('Not found', {status: 404, headers});
  const p = analyticsParams(Object.fromEntries(new URL(req.url).searchParams), ['empresa', 'mes']);
  if (!p?.org || !p.month) return new Response('Invalid request', {status: 400, headers});
  try {
    const rate = await consumeRateLimit('prisma-analytics-export:' + p.org, 20, 3600);
    if (!rate.allowed) return new Response('Rate limited', {status: 429, headers});
    const r = await exportMonthlyReport(p.org, p.month);
    if (!r) return new Response('Unauthenticated', {status: 401, headers});
    if ('forbidden' in r) return new Response('Not found', {status: 404, headers});
    return new Response(r.csv, {headers: {...headers, 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="prisma-analytics-${p.month}.csv"`}});
  } catch { return new Response('Unavailable', {status: 503, headers}); }
}
