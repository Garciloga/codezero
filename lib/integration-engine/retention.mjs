import { IntegrationError } from "./core.mjs";

/**
 * Tenant-scoped retention worker for trusted maintenance operators only.
 * Explicit server authorization is mandatory; never invoke from browser input.
 * Retained event IDs provide duplicate protection only within the retention
 * window. There is no global / cross-tenant purge API.
 */
const fail=(code,message)=>{throw new IntegrationError(code,message)};
const TENANT=/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const DAY_MS=86400000;
const isDayCount=(n)=>Number.isInteger(n)&&n>=30&&n<=3650;
const date=(n)=>{
  if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)fail("INVALID_INPUT","invalid maintenance date");
  return new Date(n).toISOString();
};
const sql={
  deleteRuns:`WITH victims AS (
    SELECT tenant_id,id FROM garciloga_integrations.runs
    WHERE tenant_id=$1 AND status IN ('succeeded','dead')
      AND created_at < $2::timestamptz
    ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT $3
  )
  DELETE FROM garciloga_integrations.runs AS r USING victims AS v
  WHERE r.tenant_id=v.tenant_id AND r.id=v.id
  RETURNING r.id`,
  deleteEvents:`WITH victims AS (
    SELECT e.tenant_id,e.id FROM garciloga_integrations.events AS e
    WHERE e.tenant_id=$1 AND e.received_at < $2::timestamptz
      AND NOT EXISTS (
        SELECT 1 FROM garciloga_integrations.runs AS r
        WHERE r.tenant_id=e.tenant_id AND r.event_id=e.id
      )
    ORDER BY e.received_at,e.id FOR UPDATE OF e SKIP LOCKED LIMIT $3
  )
  DELETE FROM garciloga_integrations.events AS e USING victims AS v
  WHERE e.tenant_id=v.tenant_id AND e.id=v.id
  RETURNING e.id`,
};
export function createIntegrationRetention({
  db,authorize,clock=()=>Date.now(),reportMetric=()=>{},
}={}) {
  if(!db || typeof db.transaction!=="function"||typeof authorize!=="function"||
    typeof clock!=="function"||typeof reportMetric!=="function"){
    fail("INVALID_CONFIG","trusted retention dependencies missing");
  }
  const runQuery=async(tx,text,args)=>{
    const result=await tx.query(text,args);
    if(!Array.isArray(result?.rows))fail("DB_PROTOCOL","expected PostgreSQL rows");
    return result.rows;
  };
  return {
    async prune({
      tenantId,actor,runRetentionDays=90,eventRetentionDays=180,batchSize=100,
    }={}) {
      if(typeof tenantId!=="string"||!TENANT.test(tenantId))fail("INVALID_INPUT","invalid tenant");
      if(!actor || actor.tenantId!==tenantId ||
        await authorize({actor,tenantId,permission:"integrations:maintenance"})!==true){
        fail("FORBIDDEN","tenant maintenance denied");
      }
      if(!isDayCount(runRetentionDays)||!isDayCount(eventRetentionDays) ||
         eventRetentionDays<runRetentionDays||
         !Number.isInteger(batchSize)||batchSize<1||batchSize>500){
        fail("INVALID_INPUT","invalid retention policy");
      }
      const now=clock();
      const runsBefore=date(now-runRetentionDays*DAY_MS);
      const eventsBefore=date(now-eventRetentionDays*DAY_MS);
      const result=await db.transaction(async tx=>{
        // Delete final runs before orphaned events. Never delete queued/running
        // runs or any event still referenced by a retained run.
        const runs=await runQuery(tx,sql.deleteRuns,[tenantId,runsBefore,batchSize]);
        const events=await runQuery(tx,sql.deleteEvents,[tenantId,eventsBefore,batchSize]);
        return {tenantId,deletedRuns:runs.length,deletedEvents:events.length,
          mayHaveMore:runs.length===batchSize||events.length===batchSize};
      });
      try{reportMetric(Object.freeze({kind:"integration.retention",tenantId,
        deletedRuns:result.deletedRuns,deletedEvents:result.deletedEvents}));}
      catch{/* telemetry is best-effort and must not cause duplicate deletes */}
      return result;
    },
  };
}
