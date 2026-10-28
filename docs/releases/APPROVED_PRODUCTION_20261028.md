# Owner-approved production activation · 2026-10-28

Source: Zona #267 at 979fdb247f52957dde5475a6fd8cdd1ff728778d. The owner explicitly requested deployment, accepted chapter 1, approved chapters 2–24 and their rubrics, and authorized laboratory, leadership hierarchy and peer cards. This does not merge #262 separately.

Production requires CODEZERO_DETROID=1, CODEZERO_DETROID_PRODUCTION=1 and workspaceProductionEnabled (canonical database and VERCEL_ENV=production). Laboratory/read/write and academy retain their separate flags and live permissions. Peer cards remain opt-in per team; photos revalidate permission after downloading bytes. No grants, teams, customer progress or Stripe settings are modified by this code.

The 23 exact proposed rubric binding hashes are approved in code; database bindings and activities must be activated in a reviewed migration using the verified owner's identity. Human review and Starter's one-chapter limit remain enforced.

Chapters 2–24 are released in Spanish; draft EN/PT/FR narrative packs remain drafts and are not silently labeled approved. For these scenarios the server preserves the authorized Spanish projection rather than throwing on a non-Spanish UI. Existing chapter 1 retains its translations. Course translations and real recovery remain outside this release. The 135 existing Experience interface translation gaps remain documented, not relabeled PASS.

Android requires a production-target artifact. A literal unsigned APK cannot be installed by Android; no QA-target APK may be presented as production. Artifact delivery is reported separately with its actual signing/build status.

Validation: prior baseline build/typecheck PASS; run updated release contracts and a new Vercel build on this exact commit. GitHub Actions billing failures are not test passes. Before activation, apply only missing migrations after schema/grant verification; do not reapply Android migrations installed under other timestamps.

Rollback: disable Detroid activation flags and redeploy/promote the previous known production deployment. Preserve attempt/evidence/rubric/audit tables; do not DROP CASCADE or rewrite historic attempts. Peer visibility can be revoked per team. No remote schema rollback is automatic.
