export const HIRING_ACTIONS = [
  'comment',
  'message',
  'assessment_request',
  'incident',
  'negotiation',
  'evaluation',
  'shortlist',
  'approval',
  'interview',
  'cancel_interview',
  'offer',
  'send_offer',
  'accept_offer',
  'decline_offer',
  'withdraw_offer',
  'placement',
  'activate_warranty',
  'claim_warranty',
  'cancel_placement',
  'cancel_room',
  'publish',
  'revoke',
] as const;
export type HiringAction = (typeof HIRING_ACTIONS)[number];
export const uuid = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    v,
  );
const text = (v: unknown, max = 2000) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const integer = (v: unknown, min: number, max: number) =>
  Number.isSafeInteger(v) && Number(v) >= min && Number(v) <= max;
export function parseCommand(raw: unknown): {
  action: HiringAction;
  input: Record<string, unknown>;
} {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw Error('TALENT_INVALID_INPUT');
  const x = raw as Record<string, unknown>;
  const action = x.action as HiringAction;
  const fail = () => {
    throw Error('TALENT_INVALID_INPUT');
  };
  if (
    !HIRING_ACTIONS.includes(action) ||
    !uuid(x.requestId) ||
    !integer(x.expectedVersion, 0, 2147483646)
  )
    fail();
  const input: Record<string, unknown> = {
    requestId: x.requestId,
    expectedVersion: x.expectedVersion,
  };
  const take = (key: string, valid: (v: unknown) => boolean) => {
    if (!valid(x[key])) fail();
    input[key] = x[key];
  };
  if (action !== 'cancel_room') take('applicationId', uuid);
  if (
    [
      'comment',
      'message',
      'assessment_request',
      'incident',
      'negotiation',
      'evaluation',
      'shortlist',
      'approval',
      'claim_warranty',
    ].includes(action)
  )
    take('text', text);
  if (action === 'evaluation') {
    take('score', (v) => integer(v, 0, 100));
    take('competency', (v) => text(v, 120));
  }
  if (action === 'shortlist')
    take('list', (v) => v === 'shortlist' || v === 'terna');
  if (action === 'approval') {
    take('decision', (v) => v === 'approve' || v === 'reject');
    take('offerId', uuid);
  }
  if (action === 'interview') {
    take(
      'scheduledAt',
      (v) =>
        typeof v === 'string' &&
        /Z$|[+-]\d\d:\d\d$/.test(v) &&
        Number.isFinite(Date.parse(v)),
    );
    take('duration', (v) => integer(v, 15, 240));
  }
  if (action === 'cancel_interview') take('interviewId', uuid);
  if (
    [
      'send_offer',
      'accept_offer',
      'decline_offer',
      'withdraw_offer',
      'placement',
    ].includes(action)
  )
    take('offerId', uuid);
  if (['accept_offer', 'decline_offer'].includes(action))
    take('responseReference', (v) => text(v, 500));
  if (['offer', 'placement'].includes(action))
    take(
      'startDate',
      (v) =>
        typeof v === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(v) &&
        new Date(v).toISOString().slice(0, 10) === v,
    );
  if (action === 'offer') {
    take('salaryCents', (v) => integer(v, 1, 1e12));
    take('currency', (v) => typeof v === 'string' && /^[A-Z]{3}$/.test(v));
    take(
      'expiresAt',
      (v) => typeof v === 'string' && Date.parse(v) > Date.now(),
    );
  }
  if (action === 'placement') take('feeCents', (v) => integer(v, 0, 1e12));
  if (
    ['activate_warranty', 'claim_warranty', 'cancel_placement'].includes(action)
  )
    take('placementId', uuid);
  if (action === 'claim_warranty') take('reason', (v) => text(v, 120));
  if (action === 'publish') {
    const p = x.profile as Record<string, unknown>;
    if (
      !p ||
      typeof p !== 'object' ||
      !text(p.name, 200) ||
      !text(p.summary, 4000) ||
      !Array.isArray(p.competencies) ||
      p.competencies.length > 50 ||
      !Array.isArray(p.evidence) ||
      p.evidence.length > 30
    )
      fail();
    for (const c of p.competencies as Record<string, unknown>[])
      if (!c || !text(c.name, 120) || !integer(c.score, 0, 100)) fail();
    // Explicit authorized summaries, no storage paths, raw reports, emails or signed URLs.
    for (const e of p.evidence as Record<string, unknown>[])
      if (
        !e ||
        !text(e.title, 200) ||
        !text(e.summary, 4000) ||
        !['interview', 'roleplay', 'work_sample'].includes(String(e.kind))
      )
        fail();
    input.profile = {
      name: p.name,
      summary: p.summary,
      competencies: (p.competencies as Record<string, unknown>[]).map((c) => ({
        name: c.name,
        score: c.score,
      })),
      evidence: (p.evidence as Record<string, unknown>[]).map((e) => ({
        title: e.title,
        summary: e.summary,
        kind: e.kind,
      })),
    };
  }
  return { action, input };
}
