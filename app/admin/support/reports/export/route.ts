import {createServerSupabase} from '../../../../../lib/supabase-server';
import {createAdminSupabase, requireAdmin} from '../../../../../lib/admin';
import {supportReportCsv} from '../../../../../lib/support-report-csv.mjs';

export const dynamic = 'force-dynamic';
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

export async function GET() {
  if (process.env.CODEZERO_ENVIRONMENT !== 'sandbox' ||
      process.env.GARCILOGA_SUPPORT_OPERATOR_DESK !== '1') {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  const supabase = await createServerSupabase();
  const {data:{user},error:sessionError} = await supabase.auth.getUser();
  if (sessionError || !user) return new Response(null,{status:401,headers:privateHeaders});
  try {await requireAdmin(user.id);} catch {
    return new Response(null,{status:404,headers:privateHeaders});
  }

  // Support-only reporting: never select customer IDs, names, addresses or ticket text.
  const {data,error,count} = await createAdminSupabase().from('support_tickets')
    .select('id,status,priority,category,affected_module,created_at,first_response_at,resolved_at',{count:'exact'})
    .neq('category','privacidad')
    .order('created_at',{ascending:false}).limit(500);
  if (error) return new Response(null,{status:503,headers:privateHeaders});
  let csv: string;
  try { csv = supportReportCsv(data ?? []); }
  catch { return new Response(null,{status:503,headers:privateHeaders}); }

  const day = new Date().toISOString().slice(0,10);
  return new Response(csv,{status:200,headers:{
    ...privateHeaders,
    'Content-Type':'text/csv; charset=utf-8',
    'Content-Disposition':`attachment; filename="garciloga-support-${day}.csv"`,
    'X-Support-Report-Partial':String((count ?? 0) > (data?.length ?? 0)),
  }});
}
