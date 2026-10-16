import { IntegrationError } from "./core.mjs";

// Durable connector metadata; tokens and OAuth secrets MUST remain in an
// external encrypted vault. Only opaque references enter this table.
const fail=(code,msg)=>{throw new IntegrationError(code,msg)};
const ID=/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/;
const CONNECTOR=/^[a-z][a-z0-9_.-]{0,80}$/;
const REF=/^[a-zA-Z0-9_.-]{1,128}$/;
const STATUSES=new Set(["simulated","unverified","verified","verification_failed","disabled"]);
const readDate=value=>value instanceof Date?value.toISOString():value;
const mapRow=row=>({
  tenantId:row.tenant_id,connectorId:row.connector_id,
  secretRef:row.secret_ref,enabled:row.enabled,status:row.status,
  lastCheckedAt:readDate(row.last_checked_at),
});
export function createPostgresConnectorStore(db) {
  if(!db || typeof db.query!=="function")fail("INVALID_DB","postgres query method required");
  const check=(tenantId,connectorId)=>{
    if(typeof tenantId!=="string"||!ID.test(tenantId)||typeof connectorId!=="string"||!CONNECTOR.test(connectorId)){
      fail("INVALID_INPUT","tenant or connector id invalid");
    }
  };
  const query=async(sql,args)=>{
    const result=await db.query(sql,args);
    if(!Array.isArray(result?.rows))fail("DB_PROTOCOL","expected rows array");
    return result.rows;
  };
  return {
    async put(record){
      if(!record || typeof record!=="object")fail("INVALID_INPUT","invalid connector record");
      const {tenantId,connectorId,secretRef=null,enabled,status,lastCheckedAt=null}=record;
      check(tenantId,connectorId);
      if(secretRef!==null&&(typeof secretRef!=="string"||!REF.test(secretRef)) ||
        typeof enabled!=="boolean" || !STATUSES.has(status) ||
        lastCheckedAt!==null && (typeof lastCheckedAt!=="string" || !Number.isFinite(Date.parse(lastCheckedAt)))){
        fail("INVALID_INPUT","invalid connector metadata");
      }
      await query(`INSERT INTO garciloga_integrations.connector_installations
        (tenant_id,connector_id,secret_ref,enabled,status,last_checked_at)
        VALUES($1,$2,$3,$4,$5,$6::timestamptz)
        ON CONFLICT (tenant_id,connector_id) DO UPDATE SET
        secret_ref=EXCLUDED.secret_ref,enabled=EXCLUDED.enabled,
        status=EXCLUDED.status,last_checked_at=EXCLUDED.last_checked_at,
        updated_at=now() RETURNING connector_id`,
        [tenantId,connectorId,secretRef,enabled,status,lastCheckedAt]);
    },
    async get(tenantId,connectorId){
      check(tenantId,connectorId);
      const rows=await query(`SELECT tenant_id,connector_id,secret_ref,enabled,status,last_checked_at
        FROM garciloga_integrations.connector_installations
        WHERE tenant_id=$1 AND connector_id=$2 LIMIT 1`,[tenantId,connectorId]);
      return rows.length?mapRow(rows[0]):null;
    },
    async list(tenantId){
      if(typeof tenantId!=="string"||!ID.test(tenantId))fail("INVALID_INPUT","invalid tenant");
      const rows=await query(`SELECT tenant_id,connector_id,secret_ref,enabled,status,last_checked_at
        FROM garciloga_integrations.connector_installations
        WHERE tenant_id=$1 ORDER BY connector_id LIMIT 200`,[tenantId]);
      return rows.map(mapRow);
    },
  };
}
