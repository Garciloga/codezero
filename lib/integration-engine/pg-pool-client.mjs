import { IntegrationError } from "./core.mjs";

/**
 * Adapter for a trusted node-postgres-compatible Pool.
 * pool.connect() MUST return a dedicated client for the entire transaction.
 * SQL uses positional parameters; transaction methods never use pool.query.
 *
 * This module does NOT construct a pool, read environment variables, or use
 * secrets. Connection provisioning stays with the infrastructure owner.
 */
const fail = (code, message) => { throw new IntegrationError(code, message); };

export function createPostgresPoolClient(pool, {
  statementTimeoutMs = 15000, lockTimeoutMs = 3000,
  acquireTimeoutMs = 5000,
} = {}) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") {
    fail("INVALID_DB", "pool must expose query and connect");
  }
  if (!Number.isSafeInteger(statementTimeoutMs) ||
      statementTimeoutMs < 100 || statementTimeoutMs > 120000 ||
      !Number.isSafeInteger(lockTimeoutMs) ||
      lockTimeoutMs < 1 || lockTimeoutMs >= statementTimeoutMs ||
      !Number.isSafeInteger(acquireTimeoutMs) ||
      acquireTimeoutMs < 50 || acquireTimeoutMs > 30000) {
    fail("INVALID_CONFIG", "invalid PostgreSQL transaction timeout policy");
  }

  // Query methods used outside an explicit transaction (such as settling a
  // lease) must get the same statement/lock limits as multi-query workflows.
  // A plain pool.query() bypasses SET LOCAL and can hang without a DB bound.
  const transaction = async (work) => {
      if (typeof work !== "function") fail("INVALID_INPUT", "transaction callback required");
      // A saturated/misconfigured pool may never resolve connect(). Bound
      // the await without relying on global driver settings. Late checkout
      // results are immediately discarded so they cannot leak a connection.
      let timedOut = false, acquireTimer;
      const checkout = Promise.resolve().then(() => pool.connect()).then(client => {
        if (timedOut) {
          try { client?.release?.(true); } catch { /* preserve timeout result */ }
          return null;
        }
        return client;
      });
      let client;
      try {
        client = await Promise.race([
          checkout,
          new Promise((_, reject) => {
            acquireTimer = setTimeout(() => {
              timedOut = true;
              reject(new IntegrationError("DB_ACQUIRE_TIMEOUT", "PostgreSQL connection unavailable"));
            }, acquireTimeoutMs);
          }),
        ]);
      } finally {
        clearTimeout(acquireTimer);
      }
      if (!client || typeof client.query !== "function" || typeof client.release !== "function") {
        try { client?.release?.(true); } catch { /* malformed client */ }
        fail("INVALID_DB", "pool checkout returned invalid client");
      }
      let begun = false;
      let releaseAsBroken = false;
      let commitAttempted = false;
      try {
        await client.query("BEGIN");
        begun = true;
        // Transaction-local limits are reset by COMMIT/ROLLBACK and never leak
        // to a pooled client serving another tenant. set_config parameters
        // are bound instead of interpolated into session SQL.
        await client.query(
          "SELECT set_config('statement_timeout', $1::text, true), set_config('lock_timeout', $2::text, true)",
          [String(statementTimeoutMs) + "ms", String(lockTimeoutMs) + "ms"],
        );
        const tx = Object.freeze({
          query(sql, params = []) {
            // No ambient query fallback: always use the checked-out connection.
            return client.query(sql, params);
          },
        });
        const value = await work(tx);
        commitAttempted = true;
        await client.query("COMMIT");
        begun = false;
        return value;
      } catch (error) {
        // A failed COMMIT can leave transaction outcome uncertain.
        if (commitAttempted) releaseAsBroken = true;
        if (begun) {
          try {
            await client.query("ROLLBACK");
          } catch {
            releaseAsBroken = true;
          }
        } else {
          // BEGIN or COMMIT failure may leave uncertain connection state.
          releaseAsBroken = true;
        }
        throw error;
      } finally {
        client.release(releaseAsBroken);
      }
  };
  return Object.freeze({
    transaction,
    async query(sql, params = []) {
      return transaction(tx => tx.query(sql, params));
    },
  });
}
