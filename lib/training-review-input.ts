/** Fail closed on ambiguous review controls before using the privileged review RPC.
 * Direct reviews have no stage or decision fields; staged approvals require both.
 */
export type ReviewControls = {
  submissionId: string;
  expected: string | null;
  stage: number | null;
  decision: 'approve' | 'request_changes';
  assistance: 'guided' | 'independent';
  feedback: string;
  errors: string[];
};
const CRITICAL_ERRORS = new Set([
  'data_exposure','unauthorized_change','invented_commitment','unverified_closure',
]);
function single(form: FormData, key: string): string | null {
  const values = form.getAll(key);
  return values.length === 1 && typeof values[0] === 'string' ? values[0] : null;
}
export function readTrainingReviewControls(form: FormData): ReviewControls | null {
  const submissionId=single(form,'submission_id');
  const feedback=single(form,'feedback');
  const assistance=single(form,'assistance');
  if (!submissionId || feedback === null || assistance === null ||
      feedback.trim().length < 40 || feedback.length > 6000 ||
      !['guided','independent'].includes(assistance)) return null;
  const expectValues=form.getAll('expected');
  if (expectValues.length>1 || (expectValues.length===1 && typeof expectValues[0]!=='string')) return null;
  const expected=expectValues.length ? (expectValues[0] as string || null) : null;
  const stageValues=form.getAll('stage'),decisionValues=form.getAll('decision');
  if (stageValues.length>1 || decisionValues.length>1) return null;
  const staged=stageValues.length===1;
  let stage: number|null=null;
  let decision: 'approve'|'request_changes'='approve';
  if (staged) {
    const raw=stageValues[0];
    if (typeof raw!=='string' || !/^[0-7]$/.test(raw)) return null;
    stage=Number(raw);
    if (decisionValues.length!==1 || typeof decisionValues[0]!=='string' ||
      !['approve','request_changes'].includes(decisionValues[0])) return null;
    decision=decisionValues[0] as 'approve'|'request_changes';
  } else if (decisionValues.length!==0) {
    // Direct review has no approval-stage decision; never silently ignore one.
    return null;
  }
  const errors=form.getAll('errors');
  if (errors.length>CRITICAL_ERRORS.size || errors.some(e=>typeof e!=='string'||!CRITICAL_ERRORS.has(e)) ||
    new Set(errors).size!==errors.length) return null;
  return {submissionId,expected,stage,decision,assistance:assistance as 'guided'|'independent',
    feedback,errors:errors as string[]};
}
