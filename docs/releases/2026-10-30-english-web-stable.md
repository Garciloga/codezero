# Garciloga · English public experience and web release boundary
Date: 2026-10-30  
Base: main `3cbde214be7a4c3ffafeed8328c25456f5b887f0`  
Branch: `feat/en-public-release-20261030`

## Scope delivered in this candidate

- Added 199 English catalogue entries covering current public home, Android-first mobile landing, Downloads disclosures, About, personal Orbit X dashboard, Prisma decision panel and selected navigation/profile labels.
- Preserved the existing language selection, cookie/account persistence and other language catalogues (ES/PT/FR).
- Maintained Spanish as the default language. No roles, plan identifiers, permissions, billing settings, user records or Supabase schemas changed.
- Added server-side translation wrappers to the authenticated Orbit X personal dashboard and Prisma decision overview, plus nested public mobile landing, product overview, product pillars and product walkthrough components, which previously had no direct localized-tree boundary.
- Updated public home to describe the installable web app as the official **web** experience, without advertising any debug APK as a signed, certified commercial installer.
- Corrected the public roadmap text that incorrectly claimed a native Android APK was officially distributable.
- Kept the separate optional 1.3.0 debug beta accurately identified in Downloads, including signing warnings and advice not to replace installed 1.3.2.
- Added/updated regression tests guarding English public and Prisma/Orbit messages, web install link and Android signing/distribution boundaries.

## Verified from source (not from an executed browser session)

- Client and server translation infrastructure supports ES/EN/PT/FR and consumes `lib/localization/en-complete.json`; the build generates section-specific dictionaries from source.
- In the audited public text nodes, the new English entries resolve all previously missing Spanish literals on the About page, nearly all literals on the public home, and the mobile-first home. Remaining apparent gaps from the lightweight extraction are already-English brand slogans and dynamic interpolations/CSS fragments.
- The native approved release constant has `distributable: false`. The verified APK route cannot treat debug artifacts as an official distribution.
- Existing test assertions for the public Android install entry were updated for the new web-app CTA.

## What this does **not** certify

This change alone is **not** a complete, reviewed English localization of every authenticated screen, organization workspace, Prisma chapter, notification, email, export or user-generated content. Historical translation inventory and prior build gates must be rerun against this candidate. Machine-suggested English content still requires editorial review where applicable.

The separate native Android debug APK **must not** be relabeled as a production APK. A production-grade native release requires a release-signed, independently verified binary and device acceptance; this PR supplies no new APK.

The closed-beta participant route is a separately gated experiment; this change does not delete beta participants or silently change enrollment flags.

## Release validation

1. `node --test tests/public-english-release.test.mjs tests/garciloga-android-install-entry.test.mjs tests/android-public-beta-release.test.mjs`
2. `node scripts/localization-audit.mjs` and a human review of the EN catalogue delta.
3. `npm run typecheck && npm run build`.
4. Browser smoke in ES and EN: home, About, Downloads, login, plan selection, authenticated navigation, mobile width, language persistence and no unexpected Spanish labels.
5. Confirm the Vercel preview is READY at the candidate commit. Validate access/tenant boundaries and essential checkout behavior without changing production billing.
6. Only then merge and verify the new production SHA, deployment status and public smoke. Postpone any wider "all modules fully translated" or "native APK stable" announcement until there is evidence.

**State of this document:** code-only handoff. No deployment, runtime certification, store review or external signing claimed.
