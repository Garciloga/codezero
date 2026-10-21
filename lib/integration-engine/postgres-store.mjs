import { IntegrationError } from "./core.mjs";

/**
 * Postgres transaction client contract:
 * db.query(sql, params) -> {rows: [...]}
 * db.transaction(async tx => ...) runs on ONE connection, BEGIN/COMMIT/ROLLBACK.
 * Never pass a generic Supabase HTTP/PostgREST client: it cannot guarantee
 * same-connection transactions, advisory locks or FOR UPDATE SKIP LOCKED.
 *
 * Requires the private garciloga_integrations/schema.sql to have been applied
 * separately in approved QA. No schema modification occurs in this adapter.
 */
const SCHEMA = "garciloga_integrations";
const bad = (code, message) => { throw new IntegrationError(code, message); };
const dt = ms => {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms > 8640000000000000) bad("INVALID_CLOCK", "invalid timestamp");
  return new Date(ms).toISOString();
};
const query = async (client, sql, args) => {
  const result = await client.query(sql, args);
  if (!result || !Array.isArray(result.rows)) bad("DB_PROTOCOL", "query must return rows array");
  return result.rows;
};
const fromPg = value => {
  if (value == null) return value;
  if (typeof value === "string") return JSON.parse(value);
  return value;
};
const hydrate = row => ({
  id: row.id, tenantId: row.tenant_id, workflowId: row.workflow_id,
  event: fromPg(row.event), action: fromPg(row.action),
  maxAttempts: row.max_attempts, attempts: row.attempts, status: row.status,
  nextAt: new Date(row.next_at).getTime(), leaseUntil: row.lease_until == null ? null : new Date(row.lease_until).getTime(),
  leaseId: row.lease_id, lastError: row.last_error, history: fromPg(row.history),
});
const validateDb = db => {
  if (!db || typeof db.query !== "function" || typeof db.transaction !== "function") {
    bad("INVALID_DB", "Postgres query and transaction methods required");
  }
};

export function createPostgresIntegrationStore(db) {
  validateDb(db);
  return {
    async saveWorkflow(w) {
      await query(db, `INSERT INTO ${SCHEMA}.workflows
        (tenant_id,id,event_type,enabled,body) VALUES ($1,$2,$3,$4,$5::jsonb)
        ON CONFLICT (tenant_id,id) DO UPDATE SET event_type=EXCLUDED.event_type,
        enabled=EXCLUDED.enabled,body=EXCLUDED.body,updated_at=now()
        RETURNING id`, [w.tenantId,w.id,w.trigger.eventType,w.enabled,JSON.stringify(w)]);
    },
    async workflowsFor(tenantId, type) {
      const rows = await query(db, `SELECT body FROM ${SCHEMA}.workflows
        WHERE tenant_id=$1 AND event_type=$2 AND enabled=true ORDER BY id ASC`, [tenantId,type]);
      return rows.map(row => fromPg(row.body));
    },
    async ingest(event, selected, now, maxEvents, windowMs) {
      const at = dt(now);
      const windowStart = dt(Math.max(0, now - windowMs));
      // Atomic per-tenant lock + idempotency + rate check + enqueue.
      return db.transaction(async tx => {
        await query(tx, "SELECT pg_advisory_xact_lock(hashtextextended($1::text, 9761))", [event.tenantId]);
        const already = await query(tx, `SELECT 1 FROM ${SCHEMA}.events
          WHERE tenant_id=$1 AND id=$2 LIMIT 1`, [event.tenantId,event.id]);
        if (already.length) return { accepted:false, runIds:[] };
        const rate = await query(tx, `SELECT count(*)::int AS total FROM ${SCHEMA}.events
          WHERE tenant_id=$1 AND received_at > $2::timestamptz`, [event.tenantId,windowStart]);
        if (Number(rate[0]?.total ?? 0) >= maxEvents) bad("RATE_LIMITED", "tenant event limit exceeded");
        await query(tx, `INSERT INTO ${SCHEMA}.events(tenant_id,id,type,body,received_at)
          VALUES($1,$2,$3,$4::jsonb,$5::timestamptz)`,
          [event.tenantId,event.id,event.type,JSON.stringify(event),at]);
        const runIds = [];
        for (const w of selected) {
          if (w.tenantId !== event.tenantId || w.trigger.eventType !== event.type || !w.enabled) {
            bad("INVALID_WORKFLOW", "out-of-tenant workflow");
          }
          const id = w.id + ":" + event.id;
          runIds.push(id);
          const history = JSON.stringify([{ type:"enqueued", at:now }]);
          await query(tx, `INSERT INTO ${SCHEMA}.runs
            (tenant_id,id,workflow_id,event_id,event,action,max_attempts,
             attempts,status,next_at,history,created_at)
            VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,0,'queued',
                   $8::timestamptz,$9::jsonb,$8::timestamptz)`,
            [event.tenantId,id,w.id,event.id,JSON.stringify(event),
             JSON.stringify(w.action),w.maxAttempts,at,history]);
        }
        return { accepted:true, runIds };
      });
    },
    async claimDue(tenantId, now, batchSize, leaseMs, excludeRunIds = []) {
      if(!Array.isArray(excludeRunIds) || excludeRunIds.length > 50 ||
         excludeRunIds.some(id => typeof id !== "string" || id.length < 3 || id.length > 257)) {
        bad("INVALID_INPUT", "invalid claimed run exclusions");
      }
      const at = dt(now), until = dt(now + leaseMs);
      return db.transaction(async tx => {
        // Exhausted leases are moved to DLQ, never executed a further time.
        // Fence exhausted leases in bounded, skip-locked batches. A previous
        // unbounded UPDATE could wait on a different worker's row lock and
        // stall the entire tenant queue during a large DLQ backlog.
        await query(tx, `WITH exhausted AS (
          SELECT tenant_id,id FROM ${SCHEMA}.runs
          WHERE tenant_id=$1 AND attempts>=max_attempts
            AND ((status='running' AND lease_until <= $3::timestamptz)
              OR (status='queued' AND next_at <= $3::timestamptz))
          ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT 200
        )
        UPDATE ${SCHEMA}.runs AS r SET status='dead',
          lease_until=NULL,lease_id=NULL,last_error='LEASE_EXPIRED',
          history=r.history || jsonb_build_array(jsonb_build_object('type','dead','at',$2::bigint,
            'attempt',r.attempts,'errorCode','LEASE_EXPIRED'))
        FROM exhausted
        WHERE r.tenant_id=exhausted.tenant_id AND r.id=exhausted.id`,
          [tenantId,now,at]);
        const rows = await query(tx, `WITH due AS (
          SELECT tenant_id,id FROM ${SCHEMA}.runs
          WHERE tenant_id=$1 AND attempts<max_attempts
          AND NOT (id = ANY($6::text[]))
          AND ((status='queued' AND next_at <= $2::timestamptz)
            OR (status='running' AND lease_until <= $2::timestamptz))
          ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT $3
        )
        UPDATE ${SCHEMA}.runs AS r SET
          attempts=r.attempts+1,status='running',lease_until=$4::timestamptz,
          lease_id=gen_random_uuid(),
          history=r.history || jsonb_build_array(jsonb_build_object('type',
            CASE WHEN r.status='running' THEN 'lease_recovered' ELSE 'started' END,
            'at',$5::bigint,'attempt',r.attempts+1))
        FROM due WHERE r.tenant_id=due.tenant_id AND r.id=due.id RETURNING r.*`,
          [tenantId,at,batchSize,until,now,excludeRunIds]);
        return rows.map(hydrate);
      });
    },
    async settle(tenantId, runId, leaseId, outcome, now) {
      const at=dt(now);
      const retryable=outcome.ok ? false : outcome.retryable === true;
      const delay=outcome.ok ? 0 : Math.max(0, Math.min(600000, Number(outcome.delayMs) || 0));
      const next=dt(now + delay);
      const safeError=outcome.ok ? null : (/^[A-Z][A-Z0-9_]{1,47}$/.test(String(outcome.error ?? "")) ?
        String(outcome.error) : "HANDLER_FAILED");
      const rows = await query(db, `UPDATE ${SCHEMA}.runs SET
        status=CASE WHEN $4::boolean THEN 'succeeded'
          WHEN NOT $5::boolean OR attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
        last_error=$6,lease_until=NULL,lease_id=NULL,next_at=$7::timestamptz,
        history=history || jsonb_build_array(jsonb_build_object(
          'type',CASE WHEN $4::boolean THEN 'succeeded'
            WHEN NOT $5::boolean OR attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
          'at',$8::bigint,'attempt',attempts,'errorCode',$6::text))
        WHERE tenant_id=$1 AND id=$2 AND lease_id=$3::uuid AND status='running'
          AND lease_until > $9::timestamptz RETURNING id`,
        [tenantId,runId,leaseId,outcome.ok===true,retryable,safeError,next,now,at]);
      // Expired worker's result is fenced off, including success.
      return rows.length===1;
    },
    async listRuns(tenantId) {
      const rows = await query(db, `SELECT * FROM ${SCHEMA}.runs
        WHERE tenant_id=$1 ORDER BY created_at DESC,id DESC LIMIT 200`, [tenantId]);
      return rows.map(hydrate);
    },
    async retryDead(tenantId, runId, now) {
      const at=dt(now);
      const rows = await query(db, `UPDATE ${SCHEMA}.runs SET
        status='queued',attempts=0,lease_until=NULL,lease_id=NULL,last_error=NULL,
        next_at=$3::timestamptz,
        history=history || jsonb_build_array(jsonb_build_object('type','manual_retry','at',$4::bigint))
        WHERE tenant_id=$1 AND id=$2 AND status='dead' RETURNING id`,
        [tenantId,runId,at,now]);
      return rows.length===1;
    },
  };
}
