# Nara Copilot — Phase 3: Private Meta draft review (QA only)

## Grounded QA status (2026-11-05)
- App: Garciloga Nara Copilot, Meta Facebook/Instagram owner authorization previously completed in isolated QA.
- Connection status is `pending_publish_review`. Selected business Page: Garciloga; Facebook and Instagram both listed as verified by Meta.
- QA host: `https://nara-qa.garciloga.com`; separate from production and general QA branch.
- New table: `public.nara_social_post_drafts`, schema `supabase/migrations/20261105083000_nara_social_post_drafts_qa_v1.sql`.
- QA migration applied to project `lfbviwinvgcydgcpfezp`. No production SQL has been applied.
- Table RLS enabled. No `anon` or `authenticated` SELECT; `service_role` server-only access after strict authenticated `owner` role check.

## Delivered
1. Read-only pure validation `lib/nara-copilot/meta-drafts.mjs` reuses strict `assessDirectDraft` for caption, media domain, credentials leaks, and ISO future dates.
2. Owner-only `GET /api/admin/marketing/copilot/drafts`: newest 30 review drafts, safe fields only.
3. Owner-only `POST /api/admin/marketing/copilot/drafts`: bounded body, trusted origin, rate limit 20/hour, QA origin + Vercel Preview + QA DB + configured Meta OAuth, verified selected network, token valid, duplicate-safe UUIDv4 idempotency key + SHA-256 body fingerprint, safe status `pending_review`.
4. Owner-only `POST /api/admin/marketing/copilot/drafts/cancel`: owner-scoped, rate limited, idempotent `cancelled` status. Never calls Meta.
5. Responsive transparent review UI in `/admin/marketing/copilot` for Facebook/Instagram with a target date, media, private list and cancellation.
6. Contract tests `tests/nara-copilot-meta-drafts.test.mjs` run under `npm run test:nara` inside the Vercel `prebuild` pipeline.

## Deliberate safety boundaries
- No Meta Graph mutations, Instagram media-container creation, publishing endpoints, worker, cron, or jobs in this phase.
- No payment, ads, sponsored content, or email distribution. Buffer and Metricool remain untouched.
- `scheduled_at` is **a target review date, not an automatic execution time**.
- Only `pending_review` and `cancelled` are valid draft states; DB rejects any `approved`, `queued`, `published` or `active` status.
- Never place App Secret, token encryption key, user token or Page token in API JSON, Git or browser localStorage.
- Owner must explicitly approve any future mutation to public social accounts; do not infer that from a saved draft.
- QA still needs an authenticated owner browser save/list/cancel test before declaring this feature E2E verified.

## Next controlled milestones
- Phase 4: build audit trail and deterministic provider-specific validation of each network's permitted media formats, image ratios, current token state, and Page identity.
- Phase 5: build durable outbox with lease, idempotency, retry window, deduplication, receipt and source attribution. Keep all dispatch switches OFF by default.
- Phase 6: isolated negative tests + explicit owner approval for **one** real post. Only then enable a safe posting worker on a selected network; continue Buffer/Metricool until a verified replacement exists.
- Independently handle authorization refresh before token expiry and Meta app review for production usage.
