/** PostgreSQL CLI safeguards for identity's isolated, disposable CI database. */
export const ISOLATED_PG = Object.freeze({
  IDENTITY_LOCAL_POSTGRES: '1',
  PGHOST: '127.0.0.1',
  PGPORT: '55432',
  PGDATABASE: 'identity_access_ci',
  PGUSER: 'identity_access_ci',
});

/** Never forward inherited PGHOSTADDR, PGSERVICE, PGOPTIONS or other libpq settings. */
export function isolatedPgEnvironment(source = process.env) {
  for (const [key, expected] of Object.entries(ISOLATED_PG)) {
    if (source[key] !== expected) throw new Error('ISOLATED_POSTGRES_REQUIRED: ' + key);
  }
  if (typeof source.PGPASSWORD !== 'string' || !source.PGPASSWORD) {
    throw new Error('ISOLATED_POSTGRES_REQUIRED: PGPASSWORD');
  }
  return Object.freeze({
    PATH: source.PATH || '/usr/bin:/bin',
    LANG: 'C',
    PGHOST: ISOLATED_PG.PGHOST,
    PGPORT: ISOLATED_PG.PGPORT,
    PGDATABASE: ISOLATED_PG.PGDATABASE,
    PGUSER: ISOLATED_PG.PGUSER,
    PGPASSWORD: source.PGPASSWORD,
    PGCONNECT_TIMEOUT: '3',
  });
}

/** Poll the real database until the blocking session is observable; false is explicit. */
export async function awaitPgObservation(observe, {attempts = 30, delayMs = 100, sleep} = {}) {
  if (typeof observe !== 'function' || typeof sleep !== 'function' ||
      !Number.isInteger(attempts) || attempts < 1 || attempts > 100 ||
      !Number.isInteger(delayMs) || delayMs < 0 || delayMs > 1000) {
    throw new TypeError('INVALID_POSTGRES_OBSERVATION');
  }
  for (let i = 0; i < attempts; i++) {
    if (await observe() === true) return true;
    if (i + 1 < attempts) await sleep(delayMs);
  }
  return false;
}

/**
 * A concurrency test only passes when exactly one request succeeds and the
 * other fails with the invitation-state conflict raised by our SQL contracts.
 * Connection errors, permission errors, timeouts or syntax errors are NOT wins.
 */
export function assertExpectedPgConflict(failure, expectedConflicts) {
  if (!Array.isArray(expectedConflicts) || expectedConflicts.length === 0 ||
      expectedConflicts.some(code => !['INVITATION_UNAVAILABLE','NO_LONGER_PENDING'].includes(code))) {
    throw new Error('PG_RACE_INVALID_INPUT');
  }
  if (!failure || failure.status !== 'rejected') throw new Error('PG_RACE_UNEXPECTED_OUTCOME');
  const stderr = failure.reason?.stderr;
  if (typeof stderr !== 'string') throw new Error('PG_RACE_UNEXPECTED_FAILURE');
  const postgresError = /\bERROR:\s+(INVITATION_UNAVAILABLE|NO_LONGER_PENDING)(?=\s|$)/.exec(stderr);
  if (!postgresError || !expectedConflicts.includes(postgresError[1])) {
    throw new Error('PG_RACE_UNEXPECTED_FAILURE');
  }
  return true;
}

export function assertPgRaceResult(results, expectedConflicts) {
  if (!Array.isArray(results) || results.length !== 2) throw new Error('PG_RACE_INVALID_INPUT');
  const successes = results.filter(result => result?.status === 'fulfilled');
  const failures = results.filter(result => result?.status === 'rejected');
  if (successes.length !== 1 || failures.length !== 1) {
    throw new Error('PG_RACE_UNEXPECTED_OUTCOME');
  }
  assertExpectedPgConflict(failures[0], expectedConflicts);
  return true;
}
