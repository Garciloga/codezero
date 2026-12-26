import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const file=new URL('../scripts/internal-expanded-a11y-qa.mjs',import.meta.url);
const code=readFileSync(file,'utf8');
test('expanded a11y runner remains read-only, origin-bound and private',()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',fileURLToPath(file)],{stdio:'pipe',timeout:15000}));
  assert.match(code,/codezero-po1vvatip-codezerov1\.vercel\.app/);
  assert.match(code,/GARCILOGA_INTERNAL_QA_URL/);
  assert.match(code,/GARCILOGA_INTERNAL_QA_HOST/);
  assert.match(code,/VERCEL_OIDC_TOKEN/);
  assert.match(code,/url\.origin!==origin/);
  assert.match(code,/\['GET','HEAD'\]/);
  assert.match(code,/old Preview session is not acceptable/);
  assert.match(code,/outside repository/);
  assert.doesNotMatch(code,/\b(fetch|axios|writeFile|unlink|rmSync)\s*\(/);
  assert.doesNotMatch(code,/console\.(?:log|error)\([^\n]*(?:session|token|headers|cookies)/);
});
test('expanded a11y covers authenticated modules with axe and mobile sizes',()=>{
  assert.match(code,/\['\/dashboard','\/internal','\/internal\/team','\/internal\/finance'/);
  assert.match(code,/\['\/dashboard','\/internal','\/internal\/finance'\]/);
  assert.match(code,/\['\/dashboard','\/internal'\]/);
  assert.match(code,/\['\/dashboard','\/programas'\]/);
  assert.match(code,/\[320,360,390,412\]/);
  assert.match(code,/axe\.run/);
  assert.match(code,/wcag21aa/);
  assert.match(code,/QA_A11Y_SUMMARY/);
  assert.match(code,/results\.fail\|\|results\.blocked/);
  assert.match(code,/pass:0,fail:0,blocked:0,skipped:0/);
  assert.match(code,/optionalDisabledRoutes=new Set\(\['\/internal\/enterprise-lab'\]\)/);
  assert.match(code,/role==='owner'&&optionalDisabledRoutes\.has\(pathname\)/);
  assert.match(code,/final\.origin===origin&&httpStatus===404/);
  assert.match(code,/result\('skipped',role\+' '\+pathname\+' OPTIONAL_FEATURE_DISABLED_HTTP_404_NOT_SCANNED'\)/);
  assert.match(code,/\[401,403,404\]\.includes\(httpStatus\)/);
  assert.doesNotMatch(code,/optionalDisabledRoutes\.has\(pathname\).*\bpass\b/);

});
test('expanded WCAG scanner is opt-in and does not alter base E2E runner',()=>{
  const shell=readFileSync(new URL('../scripts/run-internal-browser-qa.ps1',import.meta.url),'utf8');
  assert.match(shell,/param\(\[switch\]\$ExpandedA11y\)/);
  assert.match(shell,/\$status -eq 0 -and \$ExpandedA11y/);
  assert.match(shell,/scripts\/internal-expanded-a11y-qa\.mjs/);
});
