BEGIN;
INSERT INTO garciloga_integrations.workflows(tenant_id,id,event_type,enabled,body)
 VALUES ('qa-f7-jit','flow','qa.jit',true,'{}'::jsonb);
INSERT INTO garciloga_integrations.events(tenant_id,id,type,body,received_at)
 VALUES ('qa-f7-jit','e1','qa.jit','{}'::jsonb,now()),
        ('qa-f7-jit','e2','qa.jit','{}'::jsonb,now());
INSERT INTO garciloga_integrations.runs
 (tenant_id,id,workflow_id,event_id,event,action,max_attempts,attempts,status,next_at,history,created_at)
 VALUES ('qa-f7-jit','flow:e1','flow','e1','{}'::jsonb,'{}'::jsonb,3,0,'queued',
         now()-interval '2 minutes','[]'::jsonb,now()-interval '2 minutes'),
        ('qa-f7-jit','flow:e2','flow','e2','{}'::jsonb,'{}'::jsonb,3,0,'queued',
         now()-interval '1 minute','[]'::jsonb,now()-interval '1 minute');
PREPARE qa_jit_claim(text,timestamptz,int,timestamptz,bigint,text[])
 AS WITH due AS (
          SELECT tenant_id,id FROM garciloga_integrations.runs
          WHERE tenant_id=$1 AND attempts<max_attempts
          AND NOT (id = ANY($6::text[]))
          AND ((status='queued' AND next_at <= $2::timestamptz)
            OR (status='running' AND lease_until <= $2::timestamptz))
          ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT $3
        )
        UPDATE garciloga_integrations.runs AS r SET
          attempts=r.attempts+1,status='running',lease_until=$4::timestamptz,
          lease_id=gen_random_uuid(),
          history=r.history || jsonb_build_array(jsonb_build_object('type',
            CASE WHEN r.status='running' THEN 'lease_recovered' ELSE 'started' END,
            'at',$5::bigint,'attempt',r.attempts+1))
        FROM due WHERE r.tenant_id=due.tenant_id AND r.id=due.id RETURNING r.*;
EXECUTE qa_jit_claim('qa-f7-jit',now(),1,now()-interval '1 minute',1234,ARRAY[]::text[]);
DO $t$
BEGIN
 IF (SELECT attempts FROM garciloga_integrations.runs
     WHERE tenant_id='qa-f7-jit' AND id='flow:e1') <> 1 THEN
    RAISE EXCEPTION 'initial claim must select oldest first';
 END IF;
END
$t$;
-- First claim has already expired. Its id must be excluded from this batch.
EXECUTE qa_jit_claim('qa-f7-jit',now(),1,now()+interval '30 seconds',1250,ARRAY['flow:e1']::text[]);
DO $t$
DECLARE a record; b record;
BEGIN
 SELECT status,attempts,history INTO a FROM garciloga_integrations.runs
 WHERE tenant_id='qa-f7-jit' AND id='flow:e1';
 SELECT status,attempts,history INTO b FROM garciloga_integrations.runs
 WHERE tenant_id='qa-f7-jit' AND id='flow:e2';
 IF a.attempts<>1 OR b.attempts<>1 OR
    a.status<>'running' OR b.status<>'running' OR
    jsonb_array_length(a.history)<>1 OR jsonb_array_length(b.history)<>1
 THEN RAISE EXCEPTION 'excluded run was re-claimed inside same batch';
 END IF;
END
$t$;
SELECT 'PASS' AS qa_jit_result,
 (SELECT attempts FROM garciloga_integrations.runs WHERE tenant_id='qa-f7-jit' AND id='flow:e1') AS first_attempts,
 (SELECT attempts FROM garciloga_integrations.runs WHERE tenant_id='qa-f7-jit' AND id='flow:e2') AS second_attempts;
ROLLBACK;