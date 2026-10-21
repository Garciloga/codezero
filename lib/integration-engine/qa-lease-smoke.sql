-- Repeatable QA-only PostgreSQL transaction. The database is not modified after ROLLBACK.
-- This prepares EXACTLY the settle query in postgres-store.mjs.
BEGIN;
INSERT INTO garciloga_integrations.workflows (tenant_id,id,event_type,enabled,body)
VALUES ('qa-front7-fence','flow','test.created',true,'{}'::jsonb);
INSERT INTO garciloga_integrations.events (tenant_id,id,type,body,received_at)
VALUES ('qa-front7-fence','event1','test.created','{}'::jsonb,now()),
       ('qa-front7-fence','event2','test.created','{}'::jsonb,now());
INSERT INTO garciloga_integrations.runs
 (tenant_id,id,workflow_id,event_id,event,action,max_attempts,attempts,status,
  next_at,created_at,lease_id,lease_until,history)
VALUES ('qa-front7-fence','flow:event1','flow','event1','{}'::jsonb,'{}'::jsonb,3,1,
        'running',now(),now(),'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',now()+interval '60 seconds','[]'::jsonb),
       ('qa-front7-fence','flow:event2','flow','event2','{}'::jsonb,'{}'::jsonb,3,1,
        'running',now(),now(),'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',now()+interval '60 seconds','[]'::jsonb);
PREPARE front7_settle(text,text,uuid,boolean,boolean,text,timestamptz,bigint,timestamptz)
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
-- Wrong lease fence: no row affected. Wrong tenant also never settles.
EXECUTE front7_settle('qa-front7-fence','flow:event1','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true,false,NULL,now(),1234,now());
EXECUTE front7_settle('qa-other-org','flow:event1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,false,NULL,now(),1234,now());
DO $test$
BEGIN
 IF (SELECT status FROM garciloga_integrations.runs WHERE tenant_id='qa-front7-fence' AND id='flow:event1')<>'running' THEN
  RAISE EXCEPTION 'stale or foreign worker updated lease';
 END IF;
END;
$test$;
-- Valid lease success and nonretryable dead-letter classification.
EXECUTE front7_settle('qa-front7-fence','flow:event1','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true,false,NULL,now(),1234,now());
EXECUTE front7_settle('qa-front7-fence','flow:event2','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',false,false,'HANDLER_FAILED',now(),1234,now());
DO $test$
DECLARE good record; bad record;
BEGIN
 SELECT status,lease_id,history INTO good FROM garciloga_integrations.runs
 WHERE tenant_id='qa-front7-fence' AND id='flow:event1';
 SELECT status,last_error,history INTO bad FROM garciloga_integrations.runs
 WHERE tenant_id='qa-front7-fence' AND id='flow:event2';
 IF good.status<>'succeeded' OR good.lease_id IS NOT NULL OR jsonb_array_length(good.history)<>1 THEN
  RAISE EXCEPTION 'valid successful lease not committed';
 END IF;
 IF bad.status<>'dead' OR bad.last_error<>'HANDLER_FAILED' OR jsonb_array_length(bad.history)<>1 THEN
  RAISE EXCEPTION 'nonretryable failure must enter DLQ';
 END IF;
END;
$test$;
SELECT 'PASS' AS qa_result, (SELECT count(*) FROM garciloga_integrations.runs WHERE tenant_id='qa-front7-fence') AS test_runs;
ROLLBACK;
