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

export function createPostgresPoolClient(pool) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") {
    fail("INVALID_DB", "pool must expose query and connect");
  }

  return Object.freeze({
    async query(sql, params = []) {
      return pool.query(sql, params);
    },

    async transaction(work) {
      if (typeof work !== "function") fail("INVALID_INPUT", "transaction callback required");
      const client = await pool.connect();
      if (!client || typeof client.query !== "function" || typeof client.release !== "function") {
        fail("INVALID_DB", "pool checkout returned invalid client");
      }
      let begun = false;
      let releaseAsBroken = false;
      let commitAttempted = false;
      try {
        await client.query("BEGIN");
        begun = true;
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
    },
  });
}
