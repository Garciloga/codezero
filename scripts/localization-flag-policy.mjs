// Undefined means active: release checks never silently exempt a new module.
export function translationGate(file,env=process.env){
 const mixed=file.startsWith('app/role-training/mixed/')||file.startsWith('lib/mixed-role-')||/^app\/components\/(?:enterprise\/mixed-|mixed-code-editor)/.test(file);
 // Explicit unpublished editor and Spanish-only guide source: report as pending beta,
 // never as a released multilingual course. Public marketing still must be translated.
 const authoredSpanishOnly=[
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
  'app/admin/curriculum/drafts/professional-needs-20261011/page.tsx'
 ].includes(file);
 // Operations release (CRM, Excel import, licenses, retention, evaluation reports, closed beta)
 // ships behind GARCILOGA_OPERATIONS_ENABLED / GARCILOGA_CLOSED_BETA in Spanish only. Translate
 // before enabling for non-Spanish customers; until then report missing EN/PT/FR as warnings.
 const operationsSpanishOnly=/^lib\/(crm|team-import|seat-lifecycle|retention-alerts|data-lifecycle|evaluation-report|closed-beta|custom-domain|proposed-catalog)\.ts$/.test(file)
  ||/^app\/(admin\/(crm|beta|operations)|beta|teams\/\[organizationId\]\/(import|licenses|evaluation))\/page\.tsx$/.test(file)
  ||file==='app/components/enterprise/team-import.tsx';
 if(operationsSpanishOnly)return 'warning';
 return authoredSpanishOnly?'warning':mixed&&env.CODEZERO_MIXED_ROUTES==='0'?'warning':'error';
}
