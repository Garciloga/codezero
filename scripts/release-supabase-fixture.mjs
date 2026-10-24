import { randomUUID } from 'node:crypto';

// RV-4 · Synthetic Supabase Auth + PostgREST for the disposable release target.
// Accounts, tokens and rows are fictitious and exist only in this process.
// Nothing here is a real credential, user, session or production table.
export const RELEASE_FIXTURE_LOGIN = 'fixture-only-login-phrase';
export const RELEASE_PERSONAS = {
  learner: { id: '00000000-0000-4000-8000-000000000101', email: 'aprendiz@release.invalid', full_name: 'Persona Aprendiz', role: 'user', status: 'active', plan_name: 'free' },
  owner: { id: '00000000-0000-4000-8000-000000000102', email: 'operacion@release.invalid', full_name: 'Persona Operación', role: 'owner', status: 'active', plan_name: 'pro' },
  suspended: { id: '00000000-0000-4000-8000-000000000103', email: 'suspendida@release.invalid', full_name: 'Persona Suspendida', role: 'user', status: 'suspended', plan_name: 'free' },
};
const created = '2026-10-01T12:00:00.000Z';

function seed() {
  return {
    plans: [
      { name: 'free', active: true, sort_order: 1, price_monthly_cents: 0, exercise_limit: 20, exam_limit: 1, project_limit: 0 },
      { name: 'starter', active: true, sort_order: 2, price_monthly_cents: 24900, exercise_limit: 200, exam_limit: 10, project_limit: 5 },
      { name: 'pro', active: true, sort_order: 3, price_monthly_cents: 69900, exercise_limit: 1000, exam_limit: 50, project_limit: 20 },
    ],
    profiles: Object.values(RELEASE_PERSONAS).map(person => ({ ...person, deleted_at: null, billing_status: null, stripe_cancel_at_period_end: false, learning_position_key: null, preferred_locale: 'es', created_at: created, updated_at: created })),
    levels: [
      { id: 1, level_number: 1, slug: 'fundamentos', title: 'Nivel 1 · Fundamentos', description: 'Contenido sintético de certificación.', estimated_hours: 4 },
      { id: 2, level_number: 2, slug: 'practica', title: 'Nivel 2 · Práctica', description: 'Contenido sintético de certificación.', estimated_hours: 6 },
    ],
    lessons: [
      { id: 1, level_id: 1, slug: 'primer-caso', title: 'Primer caso', estimated_minutes: 10, sort_order: 1, status: 'published', content: 'Lección sintética.' },
    ],
  };
}

const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
// HS256 header without kid: supabase-js verifies such tokens through GET /auth/v1/user.
function token(person, session) {
  const now = Math.floor(Date.now() / 1000);
  return [b64({ alg: 'HS256', typ: 'JWT' }), b64({ sub: person.id, email: person.email, role: 'authenticated', aud: 'authenticated', session_id: session, iat: now, exp: now + 3600 }), 'release-fixture-signature'].join('.');
}
const authUser = person => ({ id: person.id, aud: 'authenticated', role: 'authenticated', email: person.email, email_confirmed_at: created, confirmed_at: created, app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: person.full_name }, identities: [], created_at: created, updated_at: created });

/** PostgREST filter subset: eq, neq, in, is, gt(e), lt(e). Unsupported operators match nothing. */
function matches(row, column, expression) {
  const negate = expression.startsWith('not.');
  const raw = negate ? expression.slice(4) : expression;
  const dot = raw.indexOf('.');
  const operator = raw.slice(0, dot), operand = raw.slice(dot + 1);
  const value = row[column];
  let result;
  if (operator === 'eq') result = String(value) === operand;
  else if (operator === 'neq') result = String(value) !== operand;
  else if (operator === 'in') result = operand.replace(/^\(|\)$/g, '').split(',').map(item => item.replace(/^"|"$/g, '')).includes(String(value));
  else if (operator === 'is') result = operand === 'null' ? value == null : String(value) === operand;
  else if (['gt', 'gte', 'lt', 'lte'].includes(operator)) result = { gt: value > operand, gte: value >= operand, lt: value < operand, lte: value <= operand }[operator];
  else result = false;
  return negate ? !result : result;
}
const RESERVED = new Set(['select', 'order', 'limit', 'offset', 'or', 'and', 'on_conflict', 'columns']);

export function createSupabaseFixture({ log = () => {}, tableOverrides = {} } = {}) {
  const tables = {...seed(),...tableOverrides};
  const sessions = new Map(); // access token -> persona key
  const refresh = new Map(); // refresh token -> persona key
  const unknown = new Set();
  function issue(key) {
    const session = randomUUID();
    const access = token(RELEASE_PERSONAS[key], session);
    const refreshToken = randomUUID();
    sessions.set(access, key); refresh.set(refreshToken, key);
    return { access_token: access, token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refreshToken, user: authUser(RELEASE_PERSONAS[key]) };
  }
  const caller = req => sessions.get(String(req.headers.authorization ?? '').replace(/^Bearer /, ''));

  async function body(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    try { return text ? JSON.parse(text) : {}; } catch { return {}; }
  }
  function send(res, status, payload, headers = {}) {
    res.writeHead(status, { 'Content-Type': 'application/json', ...headers });
    res.end(payload === undefined ? '' : JSON.stringify(payload));
  }
  async function auth(req, res, url) {
    const path = url.pathname.slice('/auth/v1'.length);
    if (path === '/token' && req.method === 'POST') {
      const input = await body(req);
      if (url.searchParams.get('grant_type') === 'password') {
        const key = Object.keys(RELEASE_PERSONAS).find(name => RELEASE_PERSONAS[name].email === String(input.email ?? '').toLowerCase());
        if (!key || input.password !== RELEASE_FIXTURE_LOGIN) return send(res, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
        return send(res, 200, issue(key));
      }
      if (url.searchParams.get('grant_type') === 'refresh_token') {
        const key = refresh.get(input.refresh_token);
        if (!key) return send(res, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' });
        refresh.delete(input.refresh_token);
        return send(res, 200, issue(key));
      }
    }
    if (path === '/user' && req.method === 'GET') {
      const key = caller(req);
      return key ? send(res, 200, authUser(RELEASE_PERSONAS[key])) : send(res, 401, { code: 401, error_code: 'bad_jwt', msg: 'Synthetic anonymous session' });
    }
    if (path === '/logout' && req.method === 'POST') {
      const access = String(req.headers.authorization ?? '').replace(/^Bearer /, '');
      sessions.delete(access);
      return send(res, 204);
    }
    return send(res, 401, { message: 'Synthetic anonymous session' });
  }
  async function rpc(req, res, name) {
    await body(req);
    if (name === 'consume_api_rate_limit') return send(res, 200, { allowed: true, count: 1, limit: 10, retry_after_seconds: 0 });
    unknown.add('rpc:' + name);
    return send(res, 200, null);
  }
  async function rest(req, res, url) {
    const name = url.pathname.slice('/rest/v1/'.length);
    if (name.startsWith('rpc/')) return rpc(req, res, name.slice(4));
    const single = String(req.headers.accept ?? '').includes('vnd.pgrst.object');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      await body(req);
      // Writes are acknowledged without persisting: no suite relies on stored mutations.
      return single ? send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: null, hint: null }) : send(res, 201, []);
    }
    if (!(name in tables)) unknown.add('table:' + name);
    let rows = tables[name] ?? [];
    for (const [column, expression] of url.searchParams) if (!RESERVED.has(column)) rows = rows.filter(row => matches(row, column, expression));
    const total=rows.length;
    const order=(url.searchParams.get('order')??'').split(',').filter(Boolean);
    if(order.length)rows=[...rows].sort((a,b)=>{
      for(const clause of order){const [key,direction]=clause.split('.');const x=a[key],y=b[key];if(x===y)continue;return (x>y?1:-1)*(direction==='desc'?-1:1);}return 0;
    });
    const offset=Math.max(0,Number(url.searchParams.get('offset'))||0);
    rows=rows.slice(offset);
    const limit = Number(url.searchParams.get('limit'));
    if (limit > 0) rows = rows.slice(0, limit);
    const headers = { 'Content-Range': rows.length?`${offset}-${offset+rows.length-1}/${total}`:`*/${total}` };
    if (single) return rows.length === 1 ? send(res, 200, rows[0], headers) : send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `Results contain ${rows.length} rows`, hint: null });
    return send(res, 200, rows, headers);
  }
  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1:5495');
    log(`${req.method} ${url.pathname}${url.search}`);
    try {
      if (url.pathname.startsWith('/auth/v1')) return await auth(req, res, url);
      if (url.pathname.startsWith('/rest/v1/')) return await rest(req, res, url);
      if (url.pathname.startsWith('/storage/v1/')) return send(res, 404, { message: 'Synthetic storage has no objects' });
      return send(res, 200, []);
    } catch (error) {
      return send(res, 500, { message: error.message });
    }
  }
  return { handle, unknown };
}
