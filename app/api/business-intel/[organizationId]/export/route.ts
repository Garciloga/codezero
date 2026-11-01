import {resolveBusinessContext} from '../../../../../lib/features/business-intelligence/server/context';
import {MODULE_TABLES} from '../../../../../lib/features/business-intelligence/server/queries';
import {toCsv} from '../../../../../lib/features/business-intelligence/domain/validate';
import {createAdminSupabase} from '../../../../../lib/admin';

export const dynamic = 'force-dynamic';
/** Controlled export: role must be in the org's export_roles (default owner/admin); every export is audited. */
export async function GET(req: Request, {params}: {params: Promise<{organizationId: string}>}) {
 const {organizationId} = await params;
 const module = new URL(req.url).searchParams.get('module') ?? '';
 if (!Object.hasOwn(MODULE_TABLES, module)) return new Response(null, {status: 400});
 const r = await resolveBusinessContext(organizationId);
 if (!r || !r.ctx.capabilities.includes('bi.read')) return new Response(null, {status: 404});
 const admin = createAdminSupabase();
 const s = await admin.from('business_intel_settings').select('export_roles').eq('organization_id', organizationId).maybeSingle();
 if (s.error) return new Response(null, {status: 503});
 const allowed: string[] = s.data?.export_roles ?? ['owner', 'admin'];
 if (!r.ctx.roles.some(x => allowed.includes(x))) return new Response(null, {status: 403});
 const t = MODULE_TABLES[module];
 const q = await r.supabase.from(t.table).select(t.cols).eq('organization_id', organizationId).order(t.order, {ascending: false}).limit(5000);
 if (q.error) return new Response(null, {status: 503});
 await admin.from('business_intel_audit_log').insert({organization_id: organizationId, actor_id: r.ctx.actorId, correlation_id: r.ctx.correlationId, action: 'export.csv', resource_type: module, detail: {rows: q.data.length}});
 return new Response(toCsv(q.data as any[], t.cols.split(',')), {headers: {'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="garciloga-${module}-${new Date().toISOString().slice(0, 10)}.csv"`, 'cache-control': 'no-store'}});
}
