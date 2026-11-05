import {NextResponse} from 'next/server';
import {createServerSupabase} from '../../../../../../lib/supabase-server';
import {createAdminSupabase,requireAdmin} from '../../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm,FORM_LIMIT_BYTES} from '../../../../../../lib/bounded-form';
import {prepareSupportReplay} from '../../../../../../lib/support-action-idempotency.mjs';

const actions=new Set(['assign','priority','transition','reply','note','resolve','close','reopen']);
const statuses=new Set(['open','in_progress','waiting_user']);
const priorities=new Set(['low','normal','high','urgent']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(req:Request) {
  if(process.env.CODEZERO_ENVIRONMENT!=='sandbox' || process.env.GARCILOGA_SUPPORT_OPERATOR_DESK!=='1') {
    return NextResponse.json({error:'FEATURE_NOT_ENABLED'},{status:404});
  }
  if(!isTrustedBrowserRequest(req)) return NextResponse.json({error:'INVALID_ORIGIN'},{status:403});
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return NextResponse.redirect(new URL('/login',req.url),303);
  let operatorRole:string;
  try {operatorRole=(await requireAdmin(user.id)).role;} catch {
    return NextResponse.json({error:'FORBIDDEN'},{status:403});
  }
  const rate=await consumeRateLimit('support-operator:'+user.id,60,3600);
  if(!rate.allowed) return NextResponse.json({error:'RATE_LIMITED'},{
    status:429,headers:{'Retry-After':String(rate.retry_after_seconds)}
  });
  const form=await boundedForm(req,FORM_LIMIT_BYTES).catch(()=>null);
  if(!form) return NextResponse.json({error:'INVALID_FORM'},{status:413});
  const id=Number(form.get('ticket_id'));
  const action=String(form.get('action')??'');
  if(!Number.isSafeInteger(id)||id<=0||!actions.has(action)) {
    return NextResponse.json({error:'INVALID_ACTION'},{status:400});
  }

  const {data:target,error:scopeError}=await createAdminSupabase().from("support_tickets")
    .select("id,category").eq("id",id).maybeSingle();
  if(scopeError)return NextResponse.json({error:'UNAVAILABLE'},{status:503});
  if(!target||(target.category==="privacidad"&&operatorRole!=="owner"))
    return NextResponse.json({error:'TICKET_NOT_FOUND'},{status:404});

  // Each action receives only whitelisted fields; no client-controlled actor or tenant.
  const payload:Record<string,string|null>={};
  const body=String(form.get('body')??'').trim();
  const state=String(form.get('status')??'');
  const priority=String(form.get('priority')??'');
  const assignee=String(form.get('assignee_id')??'').trim();
  if(action==='assign') {
    if(assignee!==''&&!uuid.test(assignee)) return NextResponse.json({error:'INVALID_ASSIGNEE'},{status:400});
    payload.assignee_id=assignee||null;
  } else if(action==='priority') {
    if(!priorities.has(priority)) return NextResponse.json({error:'INVALID_PRIORITY'},{status:400});
    payload.priority=priority;
  } else if(action==='transition') {
    if(!statuses.has(state)) return NextResponse.json({error:'INVALID_STATUS'},{status:400});
    payload.status=state;
  } else if(action==='reply'||action==='note'||action==='resolve') {
    if(body.length<1||body.length>8000||(action==='resolve'&&(body.length<8||body.length>2000))) {
      return NextResponse.json({error:'INVALID_BODY'},{status:400});
    }
    payload.body=body;
    if(action==='reply') {
      if(state!=='waiting_user'&&state!=='in_progress') return NextResponse.json({error:'INVALID_STATUS'},{status:400});
      payload.status=state;
    }
  }
  const replayEnabled = process.env.CODEZERO_ENVIRONMENT === 'sandbox' &&
    process.env.GARCILOGA_SUPPORT_ACTION_IDEMPOTENCY === '1';
  const admin = createAdminSupabase();
  let result;
  if (replayEnabled && (action === 'reply' || action === 'note')) {
    let replay;
    try {
      replay = prepareSupportReplay(action === 'reply' ? 'operator_reply' : 'operator_note',
        String(form.get('request_id') ?? ''), body, action === 'reply' ? state : undefined);
    } catch {
      return NextResponse.json({error:'INVALID_REPLAY_REQUEST'},{status:400});
    }
    result = await admin.rpc('submit_support_action_once',{
      p_actor:user.id,p_ticket:id,p_action:replay.action,
      p_request_id:replay.requestId,p_payload:replay.payload
    });
  } else {
    result = await admin.rpc('support_operator_action',{
      p_actor:user.id,p_ticket:id,p_action:action,p_payload:payload
    });
  }
  const {error}=result;
  if(error?.message.includes('REQUEST_CONFLICT')) {
    return NextResponse.json({error:'REQUEST_CONFLICT'},{status:409});
  }
  if(error) {
    const code=error.message??'';
    if(code.includes('TICKET_NOT_FOUND')) return NextResponse.json({error:'TICKET_NOT_FOUND'},{status:404});
    if(code.includes('FORBIDDEN')) return NextResponse.json({error:'FORBIDDEN'},{status:403});
    if(/TICKET_CLOSED|TICKET_INVALID_TRANSITION|RESOLUTION_REQUIRED|REPLY_REQUIRED/.test(code)) {
      return NextResponse.redirect(new URL('/admin/support/'+id+'?result=invalid',req.url),303);
    }
    return NextResponse.redirect(new URL('/admin/support/'+id+'?result=error',req.url),303);
  }
  return NextResponse.redirect(new URL('/admin/support/'+id+'?result=success',req.url),303);
}
