import { randomUUID } from "node:crypto";
import { IntegrationError } from "./core.mjs";

/**
 * Explicitly gated QA-only, two-connection contention probe.
 *
 * Holds a row lock on connection A while B tries the same claim. This is a
 * deterministic FOR UPDATE SKIP LOCKED check; independent connector calls
 * are not adequate evidence of overlapping worker sessions.
 *
 * NO production use. The host MUST independently verify QA project identity
 * before returning true from confirmQa. Fixture IDs are scoped and cleaned.
 */
const bad=(code,message)=>{throw new IntegrationError(code,message)};
const claimSql=`SELECT id FROM garciloga_integrations.runs
  WHERE tenant_id=$1 AND status='queued' AND next_at<=now()
  ORDER BY next_at,id FOR UPDATE SKIP LOCKED LIMIT 1`;
const query=async(client,sql,args=[])=>{
  const result=await client.query(sql,args);
  if(!Array.isArray(result?.rows))bad("DB_PROTOCOL","invalid PostgreSQL result");
  return result.rows;
};
export async function verifyQaQueueLocking({pool,confirmQa}={}) {
  if(!pool || typeof pool.connect!=="function" || typeof confirmQa!=="function"){
    bad("INVALID_CONFIG","QA connection and approval required");
  }
  if(await confirmQa()!==true)bad("QA_NOT_APPROVED","QA project identity not independently verified");
  const tenantId="qa-front7-lock-"+randomUUID().replaceAll("-","");
  let a=null,b=null,openA=false,openB=false,seeded=false;
  const clean=async()=>{
    if(!a)return;
    if(openB){try{await b.query("ROLLBACK")}catch{} openB=false}
    if(openA){try{await a.query("ROLLBACK")}catch{} openA=false}
    if(seeded){
      await a.query("BEGIN");
      try{
        await a.query("DELETE FROM garciloga_integrations.runs WHERE tenant_id=$1",[tenantId]);
        await a.query("DELETE FROM garciloga_integrations.events WHERE tenant_id=$1",[tenantId]);
        await a.query("DELETE FROM garciloga_integrations.workflows WHERE tenant_id=$1",[tenantId]);
        await a.query("COMMIT");
        seeded=false;
      }catch(e){try{await a.query("ROLLBACK")}catch{} throw e}
    }
  };
  try {
    a=await pool.connect();
    b=await pool.connect();
    if(!a || !b || a===b || typeof a.query!=="function" || typeof b.query!=="function"){
      bad("INVALID_DB","two independent PostgreSQL clients required");
    }
    const [pida,pidb]=await Promise.all([
      query(a,"SELECT pg_backend_pid() AS pid"),
      query(b,"SELECT pg_backend_pid() AS pid"),
    ]);
    if(!pida[0]?.pid || pida[0].pid===pidb[0]?.pid)bad("INVALID_DB","QA clients share PostgreSQL session");

    await a.query("BEGIN");
    openA=true;
    await a.query(`INSERT INTO garciloga_integrations.workflows
      (tenant_id,id,event_type,enabled,body)
      VALUES ($1,'flow','qa.test',true,'{}'::jsonb)`,[tenantId]);
    await a.query(`INSERT INTO garciloga_integrations.events
      (tenant_id,id,type,body,received_at)
      VALUES ($1,'event','qa.test','{}'::jsonb,now())`,[tenantId]);
    await a.query(`INSERT INTO garciloga_integrations.runs
      (tenant_id,id,workflow_id,event_id,event,action,max_attempts,status,next_at,created_at)
      VALUES ($1,'flow:event','flow','event','{}'::jsonb,
        '{"handler":"mock.record","configuration":{}}'::jsonb,3,'queued',now(),now())`,[tenantId]);
    // Mark for cleanup before COMMIT: a transport failure can leave an
    // uncertain commit result, and fixture deletion must still be attempted.
    seeded=true;
    await a.query("COMMIT");
    openA=false;

    await a.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    openA=true;
    const owner=await query(a,claimSql,[tenantId]);
    if(owner.length!==1)bad("QA_ASSERTION_FAILED","first session did not lock a run");

    await b.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    openB=true;
    const competing=await query(b,claimSql,[tenantId]);
    if(competing.length!==0)bad("QA_ASSERTION_FAILED","second session claimed a locked run");

    await a.query("ROLLBACK");openA=false;
    const afterRelease=await query(b,claimSql,[tenantId]);
    if(afterRelease.length!==1)bad("QA_ASSERTION_FAILED","released lease row is not claimable");
    await b.query("ROLLBACK");openB=false;
    return {passed:true,distinctBackends:true,lockedClaimCount:1,
      competingClaimCount:0,afterReleaseCount:1};
  } finally {
    try {await clean()} finally {
      if(a?.release)a.release();
      if(b?.release)b.release();
    }
  }
}
