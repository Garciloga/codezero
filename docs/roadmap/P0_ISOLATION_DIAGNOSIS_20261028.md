# P0 isolation and disposable concurrency review — 28 October 2026

Scope: isolated branch based on PR #274 HEAD `cf351bd5c73e4c95f75110245bbd83af2ae166cd`. GitHub `main` verified as `0f99ac02f44683f386f011ec92c0a5c0e815c876`. No Stripe calls, remote database changes, deployment or merge performed.

## Isolation BLOCKED

The supplied screenshot reports 5 PASS, 0 FAIL, 1 BLOCKED, exit 2. It does not expose the Git stderr or exact SHA, so the original cause cannot be conclusively reconstructed. The current script uses `refs/remotes/origin/main...HEAD`, records comparison errors and fails closed. A fresh independent clone with the verified remote base passes this check, with zero protected payment/migration paths changed. No gate relaxation or production-code fix is justified by this observation.

The desktop worktree also produced inconsistent Git status/worktree errors in the restricted execution environment. These are observations about the current environment, not proof of the historical failure. The original checkout was not edited.

`tests/p0-isolation-execution.test.mjs` exercises the actual readiness script in disposable real Git repositories: absent base => BLOCKED, available clean base => PASS, committed protected migration => FAIL. It also verifies arrivalEligible stays false. It runs with the ordinary `npm test` glob, intentionally outside readiness's own test list to prevent recursive execution. Fixture readiness results from the incomplete temporary repositories are not project certification evidence.

## Confirmed Docker runner defect and fix

The first actual Docker attempt failed before the concurrency workload: `Confirm test database ... FATAL: the database system is shutting down`. The PostgreSQL image's initialization server can answer socket-based pg_isready before it shuts down to start the final server. The runner now waits for `pg_isready -h 127.0.0.1` inside the same container. It retains network none, no published ports, local context restrictions, unique names, label-checked cleanup, and all capacity assertions.

Re-execution after this change: PASS; 20 clients; 1 accepted; 19 rejected for capacity; 0 unexpected; 1 reserved row; 0 prior redemptions; cleanup REMOVED. This validates this disposable workload, not all remote SQL/RLS or checkout scenarios.

## Local verification and limits

- Initial full readiness on base SHA: isolation PASS; 108/108 Node tests PASS; 47/47 in-memory PGlite checks PASS.
- Initial TypeScript invocation failed to find tsc while dependency installation was in progress. Treat as setup evidence, not a diagnosed source defect; rerun after dependencies finish.
- Initial build compiled successfully but the readiness subprocess reached its existing 180-second timeout during subsequent build work. Keep BLOCKED until a complete successful run; do not extend the gate timeout to manufacture PASS.
- New executable isolation regression and Docker contracts: 7/7 PASS after the fix.
- Final SHA verification and full readiness results are recorded in the associated draft PR and attached local JSON, separately from these pre-commit observations.

Readiness always retains exit 2 while external gates remain; even all local checks PASS cannot grant arrival eligibility. Outstanding evidence includes full independent SQL/RLS coverage, Stripe Test workflows (not run under this task's no-Stripe scope), Prisma #262 authorization integration, desktop/Android review and CI/Security/Release on the exact SHA. Keep DRAFT and uncertified.
