import { boundedForm } from '../../../../lib/bounded-form';
import { trustedWorkspaceMutation } from '../../../../lib/workspace-sandbox';
import { consumeRateLimit } from '../../../../lib/rate-limit';
import { supportSession } from '../../../../lib/support-session';
import { TalentError } from '../../../../lib/talent/core';
import { developmentCommand, developmentContext, developmentDashboard } from '../../../../lib/talent/development/server';
import { DEVELOPMENT_POLICY } from '../../../../lib/talent/development/model';

const headers = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
function failure(e: unknown) {
  const code = e instanceof TalentError ? e.code : 'TALENT_INVALID_INPUT';
  const status = code === 'TALENT_FORBIDDEN' ? 403 : code === 'TALENT_DISABLED' || code === 'TALENT_NOT_FOUND' ? 404 : code === 'TALENT_VERSION_CONFLICT' ? 409 : 400;
  return Response.json({ error: code }, { status, headers });
}

/** Authenticated JSON export of the same minimal projection visible on the dashboard. */
export async function GET(req: Request) {
  try {
    if (await supportSession()) return new Response(null, {status:403,headers});
    const org = new URL(req.url).searchParams.get('organization_id') ?? '';
    const d = await developmentDashboard(org);
    return Response.json({ exportedAt: new Date().toISOString(), policyVersion: DEVELOPMENT_POLICY,
      bridges: d.bridges, reviews: d.reviews, history: d.events, indicators: d.indicators }, {
      headers: { ...headers, 'Content-Disposition': 'attachment; filename="talent-development.json"' },
    });
  } catch (e) { return failure(e); }
}

export async function POST(req: Request) {
  if (!trustedWorkspaceMutation(req) || await supportSession()) return new Response(null,{status:403,headers});
  let form: FormData;
  try { form = await boundedForm(req, 8000); } catch { return new Response(null,{status:413,headers}); }
  try {
    const org = String(form.get('organization_id') ?? '');
    const ctx = await developmentContext(org);
    if (!(await consumeRateLimit('talent-development:' + ctx.userId, 30, 600)).allowed) return new Response(null,{status:429,headers});
    const text = (k: string) => String(form.get(k) ?? '').trim();
    const action = text('action');
    const data = action === 'invite' ? { placement_id: text('placement_id'), position_key: text('position_key') }
      : action === 'consent' ? { enroll: form.get('enroll') === 'on', skills_shared: form.get('skills_shared') === 'on',
          mobility_shared: form.get('mobility_shared') === 'on', policy_version: text('policy_version') }
      : action === 'review' ? { phase: Number(text('phase')), retained: form.get('retained') === 'on',
          adaptation: text('adaptation'), summary: text('summary'), next_review_on: text('next_review_on') }
      : { position_key: text('position_key'), vacancy_id: text('vacancy_id') };
    await developmentCommand(org, action, text('bridge_id'), Number(text('version')), data);
    return new Response(null, {status:303,headers:{...headers, Location:'/talent/desarrollo?organization_id=' + encodeURIComponent(org) + '&bridge_id=' + encodeURIComponent(text('bridge_id')) + '&saved=1'}});
  } catch (e) { return failure(e); }
}
