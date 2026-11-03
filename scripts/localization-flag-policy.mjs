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
 ].includes(file)
  // Prisma position trees (PR #432) and F3 extended chapters: DRAFT, unrouted, ES-only editorial source.
  ||file==='lib/prisma-evolution/position-trees.ts'||file.startsWith('lib/prisma-evolution/position-content/');
 // Operations release (CRM, Excel import, licenses, retention, evaluation reports, closed beta)
 // ships behind GARCILOGA_OPERATIONS_ENABLED / GARCILOGA_CLOSED_BETA in Spanish only. Translate
 // before enabling for non-Spanish customers; until then report missing EN/PT/FR as warnings.
 const operationsSpanishOnly=/^lib\/(crm|team-import|seat-lifecycle|retention-alerts|data-lifecycle|evaluation-report|closed-beta|custom-domain|proposed-catalog)\.ts$/.test(file)
  ||/^app\/(admin\/(crm|beta|operations)|beta|teams\/\[organizationId\]\/(import|licenses|evaluation))\/page\.tsx$/.test(file)
  ||file==='app/components/enterprise/team-import.tsx';
 // Internal center (Owner and staff only, Mexico: CFDI/SAT, ledger, FinOps, operations, command center, DAT-01)
 // ships in Spanish through lib/localization/internal-*.json where it is translated; remaining authored strings are
 // reported as pending, never as a released multilingual product. Customer-facing files stay blocking.
 const internalSpanishOnly=/^app\/(internal|api\/internal)\//.test(file)||/^lib\/(command-center|command-center-server|data-contract|cfdi|ops|finance-alerts)\.ts$/.test(file)
  ||['app/admin/page.tsx','app/admin/clients/page.tsx','app/admin/clients/[organizationId]/page.tsx'].includes(file);
 if(operationsSpanishOnly||internalSpanishOnly)return 'warning';
 return authoredSpanishOnly?'warning':mixed&&env.CODEZERO_MIXED_ROUTES==='0'?'warning':'error';
}
