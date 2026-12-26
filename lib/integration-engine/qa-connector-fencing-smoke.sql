-- Garciloga Frente 7 QA-only connector verification fencing.
-- Uses the exact CAS update from postgres-connectors.mjs.
-- No fixture rows persist: one transaction, final ROLLBACK.
BEGIN;
INSERT INTO garciloga_integrations.connector_installations
  (tenant_id,connector_id,secret_ref,enabled,status,generation)
 VALUES
  ('qa-f7-connector-cas','external-demo','vault-opaque-fixture',true,'unverified',0),
  ('qa-f7-connector-other','external-demo','vault-opaque-fixture',true,'unverified',0);

PREPARE qa_finish_connector(text,text,bigint,text,timestamptz) AS
UPDATE garciloga_integrations.connector_installations
        SET status=$4, last_checked_at=$5::timestamptz,
          generation=generation+1,updated_at=clock_timestamp()
        WHERE tenant_id=$1 AND connector_id=$2
          AND generation=$3::bigint AND enabled=true
        RETURNING connector_id;

-- Admin disables while external verification is outstanding.
UPDATE garciloga_integrations.connector_installations
 SET enabled=false,status='disabled',generation=generation+1
 WHERE tenant_id='qa-f7-connector-cas' AND connector_id='external-demo';

-- The prior generation=0 must no longer be allowed to mark it verified.
EXECUTE qa_finish_connector('qa-f7-connector-cas','external-demo',0,
 'verified','2026-10-16 22:00:00+00'::timestamptz);
DO $fence$
BEGIN
 IF EXISTS(
   SELECT 1 FROM garciloga_integrations.connector_installations
   WHERE tenant_id='qa-f7-connector-cas'
      AND (enabled<>false OR status<>'disabled' OR generation<>1)
 ) THEN RAISE EXCEPTION 'stale verification resurrected disabled connector'; END IF;
END
$fence$;

-- A new configuration using the SAME secret ref advances its generation.
INSERT INTO garciloga_integrations.connector_installations
 (tenant_id,connector_id,secret_ref,enabled,status)
 VALUES('qa-f7-connector-cas','external-demo','vault-opaque-fixture',true,'unverified')
 ON CONFLICT (tenant_id,connector_id) DO UPDATE SET
 secret_ref=EXCLUDED.secret_ref,enabled=EXCLUDED.enabled,
 status=EXCLUDED.status,generation=garciloga_integrations.connector_installations.generation+1;

EXECUTE qa_finish_connector('qa-f7-connector-cas','external-demo',1,
 'verified','2026-10-16 22:00:01+00'::timestamptz);
DO $fence$
BEGIN
 IF EXISTS(
  SELECT 1 FROM garciloga_integrations.connector_installations
  WHERE tenant_id='qa-f7-connector-cas' AND (status<>'unverified' OR generation<>2)
 ) THEN RAISE EXCEPTION 'previous configuration overrode newer one'; END IF;
END
$fence$;

-- The CURRENT generation can be verified atomically.
EXECUTE qa_finish_connector('qa-f7-connector-cas','external-demo',2,
 'verified','2026-10-16 22:00:02+00'::timestamptz);
DO $fence$
BEGIN
 IF NOT EXISTS(
   SELECT 1 FROM garciloga_integrations.connector_installations
   WHERE tenant_id='qa-f7-connector-cas'
     AND enabled=true AND status='verified' AND generation=3
 ) THEN RAISE EXCEPTION 'current verification not applied'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM garciloga_integrations.connector_installations
   WHERE tenant_id='qa-f7-connector-other'
     AND status='unverified' AND generation=0
 ) THEN RAISE EXCEPTION 'tenant isolation violated'; END IF;
END
$fence$;

SELECT 'PASS' AS qa_result,
 (SELECT generation FROM garciloga_integrations.connector_installations
  WHERE tenant_id='qa-f7-connector-cas') AS current_generation,
 (SELECT status FROM garciloga_integrations.connector_installations
  WHERE tenant_id='qa-f7-connector-other') AS other_tenant_status;
ROLLBACK;
