import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {enterpriseModularPreviewAllowed} from '../lib/enterprise-modular-preview-policy.ts';

const sandbox={
 CODEZERO_WORKSPACE_SANDBOX:'1',CODEZERO_ENVIRONMENT:'sandbox',
 CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
 NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
 VERCEL_ENV:'preview',
 GARCILOGA_ENTERPRISE_MODULAR_PREVIEW:'1'
};
const production={
 ...sandbox,CODEZERO_ENVIRONMENT:'production',VERCEL_ENV:'production',
 NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co',
 CODEZERO_SANDBOX_PROJECT_REF:'kwfzhpapvpdatdfwhouf'
};
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('preview requires explicit sandbox flag, not just a sandbox environment',()=>{
 assert.equal(enterpriseModularPreviewAllowed(sandbox),true);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,GARCILOGA_ENTERPRISE_MODULAR_PREVIEW:'0'}),false);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,GARCILOGA_ENTERPRISE_MODULAR_PREVIEW:undefined}),false);
});
test('preview cannot be enabled in production, even if a flag is accidentally set',()=>{
 assert.equal(enterpriseModularPreviewAllowed(production),false);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,VERCEL_ENV:'production'}),false);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,CODEZERO_ENVIRONMENT:'production'}),false);
});
test('preview cannot connect to the production database or a mismatched sandbox',()=>{
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,CODEZERO_SANDBOX_PROJECT_REF:'kwfzhpapvpdatdfwhouf'}),false);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
 assert.equal(enterpriseModularPreviewAllowed({...sandbox,NEXT_PUBLIC_SUPABASE_URL:'http://lfbviwinvgcydgcpfezp.supabase.co'}),false);
});
test('portal, API and plan navigation all use the same server-only switch',()=>{
 const gate=read('lib/enterprise-modular-preview-server.ts');
 const page=read('app/teams/[organizationId]/cotizador-modular/page.tsx');
 const api=read('app/api/enterprise-modular/quote-preview/route.ts');
 const plan=read('app/teams/[organizationId]/mi-plan/page.tsx');
 assert.match(gate,/import 'server-only'/);
 assert.match(gate,/enterpriseModularPreviewAllowed\(env\)/);
 assert.match(page,/if\(!enterpriseModularPreviewEnabled\(\)\)notFound\(\)/);
 assert.match(api,/if\(!enterpriseModularPreviewEnabled\(\)\)return fail\('PREVIEW_NOT_AVAILABLE',404\)/);
 assert.match(plan,/enterpriseModularPreviewEnabled\(\)&&<Link/);
});
