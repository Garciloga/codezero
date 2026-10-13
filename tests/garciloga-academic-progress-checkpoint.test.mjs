import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseAcademicCheckpointForm } from "../lib/academic-checkpoint-input.mjs";
import { isLessonUnlocked } from "../lib/lesson-rules.ts";
const read = path => readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("new checkpoint schema is an explicitly guarded local-only draft", () => {
 const sql=read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
 const config=read("supabase/config.toml");
 assert.match(sql,/LOCAL_ACADEMIC_PROGRESS_GUARD_FAILED/);
 assert.match(sql,/garciloga\.local_qa_explicit/);
 assert.match(sql,/academic_lesson_checkpoints/);
 assert.match(config,/\[db\.migrations\][\s\S]*enabled = false/);
 assert.doesNotMatch(sql,/\b(?:CREATE|INSERT|UPDATE|DELETE)\s+(?:TABLE\s+)?public\.certificates\b/i);
});

test("reading checkpoint cannot encode academic completion or 100 percent", () => {
 const sql=read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
 assert.match(sql,/reading_percent BETWEEN 0 AND 99/);
 assert.match(sql,/p_percent NOT BETWEEN 0 AND 99/);
 assert.match(sql,/GREATEST\(public\.academic_lesson_checkpoints\.reading_percent,EXCLUDED\.reading_percent\)/);
 for(const name of ["lesson_progress","exercise_attempts","exam_attempts","certificates"]) {
  assert.match(sql,new RegExp(name));
 }
 assert.doesNotMatch(sql,/\b(?:UPDATE|INSERT INTO)\s+public\.(?:lesson_progress|exercise_attempts|exam_attempts|certificates)\b/i);
});

test("authenticated users see only owned rows but cannot directly write or invoke service RPC",()=>{
 const sql=read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
 assert.match(sql,/ENABLE ROW LEVEL SECURITY/);
 assert.match(sql,/TO authenticated USING \(user_id = \(SELECT auth\.uid\(\)\)\)/);
 assert.match(sql,/GRANT SELECT ON public\.academic_lesson_checkpoints TO authenticated/);
 assert.match(sql,/REVOKE ALL ON public\.academic_lesson_checkpoints FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.record_academic_lesson_checkpoint\(uuid,bigint,integer\) FROM PUBLIC,anon,authenticated/);
 assert.match(sql,/SECURITY INVOKER SET search_path=''/);
});

test("API binds checkpoint ownership to verified authentication and checks entitlement",()=>{
 const s=read("app/api/lessons/checkpoint/route.ts");
 assert.match(s,/auth\.getUser\(\)/);
 assert.match(s,/p_user: user\.id/);
 assert.doesNotMatch(s,/form\.get\(["']user_id/);
 assert.match(s,/canAccessLevel\(user\.id, lesson\.levelNumber\)/);
 assert.match(s,/isTrustedBrowserRequest\(req\)/);
 assert.match(s,/consumeRateLimit/);
 const parser=read("lib/academic-checkpoint-input.mjs");
 assert.match(s,/parseAcademicCheckpointForm\(form\)/);
 assert.match(parser,/Number\.isSafeInteger\(lessonId\)/);
 assert.match(parser,/readingPercent > 99/);
 assert.match(s,/Number\.isInteger\(data\)/);
 assert.match(s,/data < readingPercent/);
 assert.match(s,/"Cache-Control": "no-store"/);
});

test("preview flags prohibit accidental production enablement",()=>{
 const s=read("app/api/lessons/checkpoint/route.ts");
 const p=read("app/learn/[level]/[lesson]/page.tsx");
 for(const code of [s,p]){
  assert.match(code,/CODEZERO_ACADEMIC_PROGRESS_DRAFT/);
  assert.match(code,/workspaceSandboxEnabled\(\)/);
 }
});

test("lesson page retrieves saved state and renders non-graded controls",()=>{
 const p=read("app/learn/[level]/[lesson]/page.tsx");
 const c=read("app/components/lesson-checkpoint.tsx");
 assert.match(p,/from\("academic_lesson_checkpoints"\)/);
 assert.match(p,/eq\("user_id", user\.id\)\.eq\("lesson_id", currentLesson\.id\)/);
 assert.match(p,/initialPercent=\{Number\(readingCheckpoint\?\.reading_percent \?\? 0\)\}/);
 assert.match(c,/useEffect/);
 assert.match(c,/method: "POST"/);
 assert.match(c,/if \(!result\.ok/);
 assert.match(c,/setPercent\(payload\.saved_percent\)/);
 assert.match(c,/No se pudo guardar/);
 assert.match(c,/No equivale a una actividad aprobada/);
});

test("isolated PostgreSQL 17 QA covers no direct write, owner isolation and monotonic saves",()=>{
 const sh=read("scripts/qa-full-foundation-postgres-ci.sh");
 assert.match(sh,/--network none/);
 assert.match(sh,/ACADEMIC_CHECKPOINT_UNGUARDED/);
 assert.match(sh,/CLIENT_COULD_WRITE_ACADEMIC_CHECKPOINT/);
 assert.match(sh,/ACADEMIC_CHECKPOINT_CROSS_USER_LEAK/);
 assert.match(sh,/ACADEMIC_CHECKPOINT_INTEGRITY_FAILED/);
 assert.match(sh,/verified_progress_unchanged/);
});

test("academic dashboards and route gates cannot mislabel failed reads as zero progress",()=>{
 const learning=read("lib/learning.ts");
 const dashboard=read("app/dashboard/page.tsx");
 const level=read("app/learn/[level]/page.tsx");
 const lesson=read("app/learn/[level]/[lesson]/page.tsx");
 for(const code of [learning,dashboard,level,lesson]){
  assert.match(code,/ACADEMIC_PROGRESS_UNAVAILABLE/);
 }
 assert.match(learning,/if \(examsError\) throw/);
 assert.match(learning,/if \(levelsError\) throw/);
 assert.match(learning,/if \(attemptsError\) throw/);
 assert.match(dashboard,/if \(progressError\) throw/);
 assert.match(level,/if \(progressError\) throw/);
 assert.match(lesson,/if \(progressError\) throw/);
 assert.match(lesson,/if \(attemptError\) throw/);
});

function checkpointForm(rows) {
 const form = new FormData();
 for (const [key,value] of rows) form.append(key,value);
 return form;
}
const valid = (id,percent) => checkpointForm([["lesson_id",id],["reading_percent",percent]]);

test("checkpoint parser accepts exactly two canonical decimal form fields",()=>{
 assert.deepEqual(parseAcademicCheckpointForm(valid("1","0")),{lessonId:1,readingPercent:0});
 assert.deepEqual(parseAcademicCheckpointForm(valid("987","99")),{lessonId:987,readingPercent:99});
 assert.deepEqual(parseAcademicCheckpointForm(valid("9007199254740991","75")),
                  {lessonId:Number.MAX_SAFE_INTEGER,readingPercent:75});
});

test("checkpoint parser rejects JS numeric coercion, invalid boundaries and ambiguities",()=>{
 for (const [id,percent] of [
  ["0","0"],["-1","25"],["+1","25"],["01","25"],[" 1","25"],
  ["1 ","25"],["0x10","25"],["1e2","25"],["1.0","25"],
  ["9007199254740992","25"],["Infinity","25"],["","25"],
  ["1","-1"],["1","100"],["1","099"],["1","01"],["1","1e1"],
  ["1","0x10"],["1","1.0"],["1"," 25"],["1","25 "],["1",""],
 ]) assert.equal(parseAcademicCheckpointForm(valid(id,percent)),null,`accepted ${id}/${percent}`);
});

test("checkpoint parser denies duplicate, foreign and uploaded form fields",()=>{
 assert.equal(parseAcademicCheckpointForm(checkpointForm([["lesson_id","1"],["lesson_id","2"],["reading_percent","25"]])),null);
 assert.equal(parseAcademicCheckpointForm(checkpointForm([["lesson_id","1"],["reading_percent","25"],["reading_percent","99"]])),null);
 assert.equal(parseAcademicCheckpointForm(checkpointForm([["lesson_id","1"],["reading_percent","25"],["user_id","attacker"]])),null);
 assert.equal(parseAcademicCheckpointForm(checkpointForm([["lesson_id","1"]])),null);
 const fileForm=valid("1","25");
 fileForm.set("reading_percent",new Blob(["25"]), "payload.txt");
 assert.equal(parseAcademicCheckpointForm(fileForm),null);
});

test("reading checkpoint rejects a published lesson when prerequisites are not complete", () => {
 const route=read("app/api/lessons/checkpoint/route.ts");
 assert.match(route,/import \{ lessonGate \} from "\.\.\/\.\.\/\.\.\/\.\.\/lib\/lesson-gate"/);
 assert.match(route,/lessonGate\(user\.id, lessonId, Number\(lesson\.lesson\.level_id\)\)/);
 assert.match(route,/if \(!unlocked\)\s*\{\s*return NextResponse\.json\(\{ error: "LESSON_LOCKED" \}, \{ status: 403 \}\)/);
 // The prerequisite check must precede any service-role RPC write.
 assert.ok(route.indexOf("if (!unlocked)") < route.indexOf('rpc("record_academic_lesson_checkpoint"'));
});

test("academic reading gate respects sequence and keeps completed lessons open", () => {
 const ordered=[101,102,103];
 const none=new Set();
 assert.equal(isLessonUnlocked(ordered,none,101),true);
 assert.equal(isLessonUnlocked(ordered,none,102),false);
 assert.equal(isLessonUnlocked(ordered,new Set([101]),102),true);
 assert.equal(isLessonUnlocked(ordered,new Set([101]),103),false);
 assert.equal(isLessonUnlocked(ordered,new Set([101,102]),103),true);
 assert.equal(isLessonUnlocked(ordered,new Set([103]),103),true);
 assert.equal(isLessonUnlocked(ordered,new Set([101,102,103]),999),false);
});

test("disposable checkpoint RPC enforces certified earlier lessons independently of the HTTP gate", () => {
 const sql=read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
 const rehearsal=read("scripts/qa-full-foundation-postgres-ci.sh");
 assert.match(sql,/RAISE EXCEPTION 'LESSON_LOCKED'/);
 assert.match(sql,/prior\.level_id=target\.level_id/);
 assert.match(sql,/prior\.sort_order < target\.sort_order/);
 assert.match(sql,/done\.user_id=p_user AND done\.lesson_id=prior\.id/);
 assert.match(sql,/done\.status='completed'/);
 assert.match(sql,/current_completion\.user_id=p_user AND current_completion\.lesson_id=p_lesson/);
 assert.match(sql,/current_completion\.status='completed'/);
 assert.match(rehearsal,/ACADEMIC_CHECKPOINT_LEGACY_COMPLETED_REVIEW_BLOCKED/);
 assert.match(rehearsal,/ACADEMIC_CHECKPOINT_LEGACY_QA_CLEANUP_FAILED/);
 assert.ok(sql.indexOf("RAISE EXCEPTION 'LESSON_LOCKED'") < sql.indexOf("INSERT INTO public.academic_lesson_checkpoints"));
 for (const signal of [
  "ACADEMIC_CHECKPOINT_LOCKED_LESSON_WRITABLE",
  "ACADEMIC_CHECKPOINT_LOCKED_LESSON_PERSISTED",
  "ACADEMIC_CHECKPOINT_UNLOCKED_LESSON_NOT_PERSISTED",
  "ACADEMIC_CHECKPOINT_PREREQUISITE_QA_CLEANUP_FAILED",
 ]) assert.ok(rehearsal.includes(signal), signal);
});

test("lesson evidence reads fail closed and ambiguous positions are rejected", () => {
 const gate = read("lib/lesson-gate.ts");
 for (const name of ["lessonError", "progressError", "exerciseError", "attemptError"]) {
   assert.match(gate,new RegExp("if \\(" + name + " \\|\\| !Array\\.isArray"));
 }
 assert.match(gate,/throw new Error\("ACADEMIC_PROGRESS_UNAVAILABLE"\)/);
 assert.match(gate,/positions\.has\(position\)/);
 assert.match(gate,/throw new Error\("ACADEMIC_LESSON_ORDER_INVALID"\)/);
 assert.match(gate,/\.order\("sort_order", \{ ascending: true \}\)\.order\("id", \{ ascending: true \}\)/);
 const route = read("app/api/lessons/checkpoint/route.ts");
 assert.match(route,/error: "ACADEMIC_PROGRESS_UNAVAILABLE"/);
 assert.match(route,/status: 503/);
 assert.ok(route.indexOf('error: "ACADEMIC_PROGRESS_UNAVAILABLE"') < route.indexOf('rpc("record_academic_lesson_checkpoint"'));
});

test("checkpoint RPC rejects duplicate published ordering and PG17 exercises it", () => {
 const sql = read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
 const rehearsal=read("scripts/qa-full-foundation-postgres-ci.sh");
 assert.match(sql,/RAISE EXCEPTION 'AMBIGUOUS_LESSON_ORDER'/);
 assert.match(sql,/second\.sort_order=first\.sort_order/);
 assert.match(sql,/first\.status='published'/);
 assert.match(sql,/second\.status='published'/);
 assert.ok(sql.indexOf("RAISE EXCEPTION 'AMBIGUOUS_LESSON_ORDER'") < sql.indexOf("INSERT INTO public.academic_lesson_checkpoints"));
 assert.match(rehearsal,/ACADEMIC_CHECKPOINT_DUPLICATE_ORDER_ALLOWED/);
 assert.match(rehearsal,/ACADEMIC_CHECKPOINT_DUPLICATE_ORDER_CLEANUP_FAILED/);
});
