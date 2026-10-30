# Garciloga · French-language release review (2026-10-30)

## Release scope
- The public language selector now treats **Français** as a released language, without changing the status of English or Portuguese.
- A final French correction layer fixes 60 source strings used in the UI, server rendering, learning curriculum, technical assessment feedback and Portuguese-authored workspace components.
- The same correction layer is applied **last** in client UI, server UI and full curriculum translators. Existing keys, interpolation, user-submitted content, code examples, permissions and billing contracts remain unchanged.
- Automated regression coverage validates released-locale policy, correction provenance, nonblank content, placeholder parity and preservation of embedded SQL/Python snippets.

## Audit evidence
- Audited 11 French catalog families: ui, server, curriculum, home, technical, client-extension, social, mixed, suggestions, complete and extension.
- The merged, effective catalog contains 13,321 unique keys, with 60 targeted editorial fixes.
- The selected high-risk Spanish and Portuguese carryover patterns have no remaining uncorrected matches in the effective merged catalog.
- This is a **targeted static localization audit**, not proof that every phrase has undergone professional human copy-editing.

## Deliberate exclusions / release boundary
- Prisma / Detroid chapters 02–24 carry `draft_needs_review` metadata and have separate human editorial/learning-integrity approval requirements. Their existence does **not** constitute approval for publication as released translated lessons.
- The existing translation-review draft gate requires an independent reviewer and verified fingerprints. No reviewer identity, approval record or official certification has been fabricated.
- Spanish-only internal / owner and unpublished course modules remain subject to their current feature-access and localization gates.
- Product release requires CI/typecheck/build plus browser QA in French (desktop and mobile) and a public smoke test after deployment. This change does not itself deploy, approve unpublished curricula or change other languages.
