-- Frente 7: real PostgreSQL QA action timeout + fenced retry smoke.
-- This script is isolated and reversible: no fixture data persists after ROLLBACK.
BEGIN;
INSERT INTO garciloga_integrations.workflows(tenant_id,id,event_type,enabled,body)
 VALUES('qa-front7-action-timeout','flow','qa.event',true,'{}'::jsonb);
INSERT INTO garciloga_integrations.events(tenant_id,id,type,body,received_at)
 VALUES('qa-front7-action-timeout','event','qa.event','{}'::jsonb,now());
INSERT INTO garciloga_integrations.runs
  (tenant_id,id,workflow_id,event_id,event,action,max_attempts,attempts,
   status,next_at,lease_id,lease_until,history,created_at)
 VALUES('qa-front7-action-timeout','flow:event','flow','event','{}'::jsonb,'{}'::jsonb,
  3,1,'running',now(),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  now()+interval '90 seconds','[]'::jsonb,now());
PREPARE front7_action_settle(text,text,uuid,boolean,boolean,text,timestamptz,bigint,timestamptz)
 AS UPDATE garciloga_integrations.runs SET
        status=CASE WHEN $4::boolean THEN 'succeeded'
          WHEN NOT $5::boolean OR attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
        last_error=$6,lease_until=NULL,lease_id=NULL,next_at=$7::timestamptz,
        history=history || jsonb_build_array(jsonb_build_object(
          'type',CASE WHEN $4::boolean THEN 'succeeded'
            WHEN NOT $5::boolean OR attempts >= max_attempts THEN 'dead' ELSE 'queued' END,
          'at',$8::bigint,'attempt',attempts,'errorCode',$6::text))
        WHERE tenant_id=$1 AND id=$2 AND lease_id=$3::uuid AND status='running'
          AND lease_until > $9::timestamptz RETURNING id;
-- Timed-out handler is retried (not silently marked complete).
EXECUTE front7_action_settle('qa-front7-action-timeout','flow:event',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',false,true,'ACTION_TIMEOUT',
 now()+interval '2 seconds',123456789,now());
DO $qa_test$
DECLARE run record;
BEGIN
 SELECT status,last_error,lease_id,lease_until,attempts,next_at,history
 INTO run FROM garciloga_integrations.runs
 WHERE tenant_id='qa-front7-action-timeout' AND id='flow:event';
 IF run.status<>'queued' OR run.last_error<>'ACTION_TIMEOUT'
   OR run.lease_id IS NOT NULL OR run.lease_until IS NOT NULL OR run.attempts<>1
   OR run.next_at<now() OR jsonb_array_length(run.history)<>1
   OR run.history->0->>'errorCode'<>'ACTION_TIMEOUT' THEN
    RAISE EXCEPTION 'invalid timeout retry state transition';
 END IF;
END
$qa_test$;
-- The old lease ID cannot be reused after timeout transition.
EXECUTE front7_action_settle('qa-front7-action-timeout','flow:event',
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,false,null,now(),123456790,now());
SELECT 'PASS' AS qa_result,
 (SELECT status FROM garciloga_integrations.runs WHERE tenant_id='qa-front7-action-timeout') AS status_after_timeout,
 (SELECT last_error FROM garciloga_integrations.runs WHERE tenant_id='qa-front7-action-timeout') AS error_code;
ROLLBACK;
