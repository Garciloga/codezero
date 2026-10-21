-- QA integration smoke test. Apply schema.sql to the isolated QA database first.
-- Executes inside a single transaction; NO fixture data survives ROLLBACK.
BEGIN;

INSERT INTO garciloga_integrations.workflows
  (tenant_id,id,event_type,enabled,body)
VALUES
 ('qa-org-a','flow-a','sample.created',true,
   '{"id":"flow-a","tenantId":"qa-org-a","enabled":true}'::jsonb),
 ('qa-org-b','flow-a','sample.created',true,
   '{"id":"flow-a","tenantId":"qa-org-b","enabled":true}'::jsonb);

INSERT INTO garciloga_integrations.events
  (tenant_id,id,type,body,received_at)
VALUES
 ('qa-org-a','event-1','sample.created',
  '{"id":"event-1","tenantId":"qa-org-a","type":"sample.created"}'::jsonb,
  now()),
 ('qa-org-b','event-1','sample.created',
  '{"id":"event-1","tenantId":"qa-org-b","type":"sample.created"}'::jsonb,
  now());

-- Duplicate delivery must be suppressed by unique (tenant_id, event_id).
INSERT INTO garciloga_integrations.events
  (tenant_id,id,type,body,received_at)
VALUES
 ('qa-org-a','event-1','sample.created','{}'::jsonb,now())
ON CONFLICT (tenant_id,id) DO NOTHING;

INSERT INTO garciloga_integrations.runs
 (tenant_id,id,workflow_id,event_id,event,action,max_attempts,
  attempts,status,next_at,history,created_at)
VALUES
 ('qa-org-a','flow-a:event-1','flow-a','event-1',
  '{"id":"event-1","tenantId":"qa-org-a"}'::jsonb,
  '{"handler":"mock.record","configuration":{}}'::jsonb,
  3,0,'queued',now(),'[{"type":"enqueued","at":0}]'::jsonb,now()),
 ('qa-org-b','flow-a:event-1','flow-a','event-1',
  '{"id":"event-1","tenantId":"qa-org-b"}'::jsonb,
  '{"handler":"mock.record","configuration":{}}'::jsonb,
  3,0,'queued',now(),'[{"type":"enqueued","at":0}]'::jsonb,now());

INSERT INTO garciloga_integrations.connector_installations
 (tenant_id,connector_id,secret_ref,enabled,status)
VALUES ('qa-org-a','fixture','vault-ref-1',true,'unverified');

-- Same SQL shape as postgres-store.mjs: fenced claim with row locks.
WITH due AS (
 SELECT tenant_id,id
 FROM garciloga_integrations.runs
 WHERE tenant_id='qa-org-a' AND status='queued' AND next_at <= now()
 ORDER BY next_at,id
 FOR UPDATE SKIP LOCKED LIMIT 1
)
UPDATE garciloga_integrations.runs AS r
 SET attempts=r.attempts+1,status='running',
     lease_until=now()+interval '30 seconds',
     lease_id=gen_random_uuid(),
     history=r.history || jsonb_build_array(jsonb_build_object('type','started','at',0))
 FROM due
 WHERE r.tenant_id=due.tenant_id AND r.id=due.id;

-- Wrong lease must fail to settle even when tenant and run match.
UPDATE garciloga_integrations.runs SET status='succeeded'
 WHERE tenant_id='qa-org-a' AND id='flow-a:event-1'
   AND lease_id='00000000-0000-0000-0000-000000000000'::uuid;

DO $qa_smoke$
DECLARE
  tenant_a_count integer;
  tenant_b_count integer;
  run_a garciloga_integrations.runs%ROWTYPE;
  run_b garciloga_integrations.runs%ROWTYPE;
  invalid_ref_blocked boolean := false;
BEGIN
 SELECT count(*) INTO tenant_a_count FROM garciloga_integrations.events WHERE tenant_id='qa-org-a';
 SELECT count(*) INTO tenant_b_count FROM garciloga_integrations.events WHERE tenant_id='qa-org-b';
 IF tenant_a_count<>1 OR tenant_b_count<>1 THEN
   RAISE EXCEPTION 'unique event IDs are not scoped per tenant';
 END IF;

 SELECT * INTO run_a FROM garciloga_integrations.runs WHERE tenant_id='qa-org-a' AND id='flow-a:event-1';
 SELECT * INTO run_b FROM garciloga_integrations.runs WHERE tenant_id='qa-org-b' AND id='flow-a:event-1';
 IF run_a.status<>'running' OR run_a.attempts<>1 OR run_a.lease_id IS NULL OR
    run_b.status<>'queued' OR run_b.attempts<>0 THEN
   RAISE EXCEPTION 'claiming queue did not isolate tenants or create lease';
 END IF;

 IF has_schema_privilege('anon','garciloga_integrations','USAGE') OR
    has_schema_privilege('authenticated','garciloga_integrations','USAGE') OR
    has_table_privilege('anon','garciloga_integrations.runs','SELECT') OR
    has_table_privilege('authenticated','garciloga_integrations.runs','SELECT') THEN
   RAISE EXCEPTION 'unprivileged API role gained access';
 END IF;

 BEGIN
   INSERT INTO garciloga_integrations.connector_installations
     (tenant_id,connector_id,secret_ref,enabled,status)
   VALUES ('qa-org-a','invalid','token with spaces',true,'verified');
 EXCEPTION WHEN check_violation THEN
   invalid_ref_blocked := true;
 END;
 IF NOT invalid_ref_blocked THEN
   RAISE EXCEPTION 'invalid credential reference was accepted';
 END IF;
END;
$qa_smoke$;

-- No persistent customer, workflow, connector, or fixture data.
SELECT 'PASS' AS qa_result,
 (SELECT count(*) FROM garciloga_integrations.workflows
  WHERE tenant_id IN ('qa-org-a','qa-org-b')) AS workflow_fixtures,
 (SELECT count(*) FROM garciloga_integrations.runs
  WHERE tenant_id IN ('qa-org-a','qa-org-b')) AS run_fixtures,
 (SELECT count(*) FROM garciloga_integrations.connector_installations
  WHERE tenant_id='qa-org-a') AS connector_fixtures;

ROLLBACK;
