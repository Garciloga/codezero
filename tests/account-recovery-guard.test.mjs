import test from "node:test";
import assert from "node:assert/strict";
import { updatePasswordForVerifiedRecovery } from "../lib/account-recovery-guard.ts";

const recoveredId = "00000000-0000-4000-8000-000000000011";
const otherId = "00000000-0000-4000-8000-000000000022";
const replacement = "synthetic-example-value";

function fakeAuth({ userId = recoveredId, lookupError = null, changeError = null, lookupThrows = false, changeThrows = false } = {}) {
  let checked = 0;
  let changed = 0;
  const auth = {
    async getUser() {
      checked += 1;
      if (lookupThrows) throw new Error("synthetic lookup failure");
      return { data: { user: userId ? { id: userId } : null }, error: lookupError };
    },
    async updateUser({ password }) {
      assert.equal(password, replacement);
      changed += 1;
      if (changeThrows) throw new Error("synthetic update failure");
      return { error: changeError };
    }
  };
  return { auth, counters: () => ({ checked, changed }) };
}

test("verified recovery identity updates exactly once, and still does not certify E2E", async () => {
  const { auth, counters } = fakeAuth();
  assert.equal(await updatePasswordForVerifiedRecovery(auth, recoveredId, replacement), "updated");
  assert.deepEqual(counters(), { checked: 1, changed: 1 });
});

test("absent verified recovery identity never even looks up or changes account", async () => {
  const { auth, counters } = fakeAuth();
  assert.equal(await updatePasswordForVerifiedRecovery(auth, null, replacement), "invalid-session");
  assert.deepEqual(counters(), { checked: 0, changed: 0 });
});

test("a different current session never receives the recovered credential", async () => {
  const { auth, counters } = fakeAuth({ userId: otherId });
  assert.equal(await updatePasswordForVerifiedRecovery(auth, recoveredId, replacement), "invalid-session");
  assert.deepEqual(counters(), { checked: 1, changed: 0 });
});

test("a signed-out session and a provider identity error fail before mutation", async () => {
  for (const config of [{ userId: null }, { lookupError: { status: 401 } }]) {
    const { auth, counters } = fakeAuth(config);
    assert.equal(await updatePasswordForVerifiedRecovery(auth, recoveredId, replacement), "invalid-session");
    assert.deepEqual(counters(), { checked: 1, changed: 0 });
  }
});

test("failed provider update does not falsely report success", async () => {
  const { auth, counters } = fakeAuth({ changeError: { status: 400 } });
  assert.equal(await updatePasswordForVerifiedRecovery(auth, recoveredId, replacement), "provider-error");
  assert.deepEqual(counters(), { checked: 1, changed: 1 });
});

test("exceptions in identity lookup or update fail closed without revealing details", async () => {
  for (const config of [{ lookupThrows: true }, { changeThrows: true }]) {
    const { auth, counters } = fakeAuth(config);
    assert.equal(await updatePasswordForVerifiedRecovery(auth, recoveredId, replacement), "provider-error");
    assert.equal(counters().checked, 1);
    assert.equal(counters().changed, config.changeThrows ? 1 : 0);
  }
});
