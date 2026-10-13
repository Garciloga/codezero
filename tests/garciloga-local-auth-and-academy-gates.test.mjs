/**
 * Automated offline regression gates, NOT an E2E certification.
 * No credentials, HTTP calls, Supabase clients, database writes or live users.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('protected learner routes verify Supabase user and fail to login when absent',()=>{
 for(const path of ['app/dashboard/page.tsx','app/profile/page.tsx','app/inicio/page.tsx']){
   const s=source(path);
   assert.match(s,/getServerUser\(\)/,path);
   assert.match(s,/if\s*\(!user\)\s*redirect\(["']\/login["']\)/,path);
 }
});

test('signout is POST-only, checks origin and refuses a false-success redirect',()=>{
 const s=source('app/api/auth/signout/route.ts');
 assert.match(s,/export async function POST\(req: Request\)/);
 assert.doesNotMatch(s,/export async function GET/);
 assert.match(s,/if \(!isTrustedBrowserRequest\(req\)\)/);
 assert.match(s,/status: 403/);
 assert.match(s,/const \{ error \} = await supabase\.auth\.signOut\(\)/);
 assert.match(s,/if \(error\) return new Response\("SIGNOUT_UNAVAILABLE", \{ status: 503 \}\)/);
 assert.match(s,/catch \{\s*return new Response\("SIGNOUT_UNAVAILABLE", \{ status: 503 \}\)/);
 assert.match(s,/new URL\("\/login", process\.env\.NEXT_PUBLIC_APP_URL \?\? req\.url\),\s*303/);
});

test('login signs in with provider, and recovery uses neutral messaging',()=>{
 const s=source('app/(public)/login/page.tsx');
 assert.match(s,/await supabase\.auth\.signInWithPassword\(\{ email, password \}\)/);
 assert.match(s,/if \(result\.error\) return setMsg\(/);
 assert.match(s,/await supabase\.auth\.resetPasswordForEmail\(email,/);
 assert.match(s,/accountRecoveryNeutralConfirmation/);
 assert.match(s,/accountEmailFailureMessage\(error, "recovery"\)/);
});

test('reset cannot change password with ordinary login or untyped OTP',()=>{
 const s=source('app/reset-password/page.tsx');
 const guard=source('lib/account-recovery-guard.ts');
 assert.match(s,/event === "PASSWORD_RECOVERY"/);
 assert.match(s,/tokenType !== "recovery"/);
 assert.match(s,/verifyOtp\(\{ token_hash: tokenHash, type: "recovery" \}\)/);
 assert.match(s,/if \(linkStatus !== "ready" \|\| !recoveredUserId\)/);
 assert.match(s,/window\.history\.replaceState/);
 assert.match(guard,/data\.user\.id !== recoveredUserId/);
 assert.match(guard,/auth\.updateUser\(\{ password: newPassword \}\)/);
 assert.ok(guard.indexOf('data.user.id !== recoveredUserId')<guard.indexOf('auth.updateUser({ password: newPassword })'));
});

test('local academy installation is structural, not proof of published lessons',()=>{
 const local=source('supabase/local_qa_drafts/020_academy_foundation.sql');
 const config=source('supabase/config.toml');
 const dashboard=source('app/dashboard/page.tsx');
 const curriculum=source('supabase/migrations/003_curriculum_seed.sql');
 assert.match(local,/create table if not exists public\.levels/);
 assert.match(local,/create table if not exists public\.lessons/);
 assert.doesNotMatch(local,/\binsert\s+into\s+public\.(?:courses|levels|lessons)\b/i);
 assert.match(config,/\[db\.migrations\][\s\S]*?enabled\s*=\s*false/);
 assert.match(config,/\[db\.seed\][\s\S]*?enabled\s*=\s*false/);
 assert.match(dashboard,/\.from\("levels"\)/);
 assert.match(dashboard,/\.from\("lessons"\)/);
 assert.match(dashboard,/\.eq\("status", "published"\)/);
 assert.match(curriculum,/insert into public\.levels/);
 assert.match(curriculum,/insert into public\.lessons/);
 // The separate seed exists, but is explicitly NOT auto-applied to QA.
});

test('job-track modules still require an explicit gated activation',()=>{
 const s=source('lib/role-training-policy.ts');
 assert.match(s,/env\.CODEZERO_ROLE_TRAINING==='1'/);
 assert.match(s,/workspaceSandboxEnabled\(env\)/);
 assert.match(s,/workspaceProductionEnabled\(env\)/);
});
