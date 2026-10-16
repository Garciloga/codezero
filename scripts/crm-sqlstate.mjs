/**
 * CRM-only PostgreSQL test assertion. Do not confuse query errors with
 * expected authorization/integrity denials.
 */
import assert from "node:assert/strict";

export async function requireSqlState(label,operation,expectedCode) {
  if (typeof expectedCode!=="string" || !/^(?:[A-Z0-9]{5})$/.test(expectedCode)) {
    throw new Error("CRM_SQLSTATE_EXPECTATION_INVALID");
  }
  let received;
  try {
    await operation();
  } catch (error) {
    received=error;
  }
  assert.ok(received,label+": expected a SQL rejection");
  assert.equal(received.code,expectedCode,label+": unexpected SQLSTATE "+String(received.code));
  return expectedCode;
}
