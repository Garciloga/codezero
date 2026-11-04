import {workspaceUser} from '../../../../../lib/workspace-server';
import {claimSlackState,companySlackAdmin,exchangeSlackCode,saveSlackInstall,slackEnabled,slackSettingsUrl} from '../../../../../lib/slack-tenant-server';

export const runtime = 'nodejs';
export async function GET(req:Request) {
  if (!slackEnabled()) return new Response(null,{status:503});
  const url = new URL(req.url), state=url.searchParams.get('state') ?? '';
  if (!/^[A-Za-z0-9_-]{43}$/.test(state)) return new Response(null,{status:400});
  const session = await workspaceUser();
  if (!session || session.profile.status !== 'active') return new Response(null,{status:401});
  let org:string|null=null;
  try { org=await claimSlackState(state,session.user.id); }
  catch { return new Response(null,{status:503}); }
  if (!org) return new Response(null,{status:403});
  const context = await companySlackAdmin(org);
  if (!context || context.user.id !== session.user.id) return new Response(null,{status:403});
  const outcome=(code:string)=>Response.redirect(slackSettingsUrl(org!,code),303);
  if (url.searchParams.has('error')) return outcome('denied');
  const code=url.searchParams.get('code') ?? '';
  if (code.length < 8 || code.length > 2000) return outcome('failed');
  try {
    const install=await exchangeSlackCode(code);
    return outcome(await saveSlackInstall(org,session.user.id,install));
  } catch {
    return outcome('failed');
  }
}
