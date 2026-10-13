// Undefined means active: release checks never silently exempt a new module.
export function translationGate(file,env=process.env){
 const mixed=file.startsWith('app/role-training/mixed/')||file.startsWith('lib/mixed-role-')||/^app\/components\/(?:enterprise\/mixed-|mixed-code-editor)/.test(file);
 // Explicit unpublished editor and Spanish-only guide source: report as pending beta,
 // never as a released multilingual course. Public marketing still must be translated.
 const authoredSpanishOnly=[
  // Not activated: Faro cross-course academic bank remains a Spanish-only synthetic draft.
  // A warning is NOT permission to publish before native ES/EN/PT/FR editorial review.
  'lib/garciloga4-simulation.ts',
  'lib/draft-expanded-curriculum.ts',
  'lib/company-help-content.ts',
  'lib/draft-course-assignment-policy.ts',
  'app/admin/curriculum/drafts/expanded/page.tsx',
  'app/components/enterprise/draft-course-assignment.tsx',
  // Owner/sandbox-only branching exercises. Their source remains ES-only editorial
  // draft; report missing EN/PT/FR as warnings, never as released translation.
  'lib/draft-branch-scenarios.ts',
  'app/learn/draft-progress/page.tsx',
  'app/components/enterprise/draft-decision-review.tsx',
  'app/admin/curriculum/drafts/next-20261011/page.tsx',
  'app/admin/curriculum/drafts/professional-needs-20261011/page.tsx',
  // Owner-only Faro preview is behind GARCILOGA_FARO_INTERNAL_PREVIEW (OFF).
  // Spanish-only editorial content is warned, not approved for public rollout.
  'app/internal/faro-lab-preview/page.tsx'
 ].includes(file);
 return authoredSpanishOnly?'warning':mixed&&env.CODEZERO_MIXED_ROUTES==='0'?'warning':'error';
}
