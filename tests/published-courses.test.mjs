import test from "node:test";import assert from "node:assert/strict";import fs from "node:fs";
import {courseProgress,lessonExists,parseLessonRef,publishedCoursesEnabled,isSlug} from "../lib/published-courses.ts";
const content={title:"Curso",summary:"x".repeat(20),audience:"Todos",modules:[{title:"M1",lessons:[{title:"L1",body:"b",minutes:5},{title:"L2",body:"b",minutes:5}]},{title:"M2",lessons:[{title:"L3",body:"b",minutes:5}]}]};
test("published courses are off by default",()=>{
 assert.equal(publishedCoursesEnabled({}),false);
 assert.equal(publishedCoursesEnabled({GARCILOGA_PUBLISHED_COURSES:"1"}),true);
});
test("progress ignores stale lessons and points to the next unread one",()=>{
 assert.deepEqual(courseProgress(content,[]),{read:0,total:3,percent:0,next:{module:0,lesson:0}});
 const p=courseProgress(content,[{module:0,lesson:0},{module:5,lesson:9}]);
 assert.equal(p.read,1);assert.deepEqual(p.next,{module:0,lesson:1});
 assert.equal(courseProgress(content,[{module:0,lesson:0},{module:0,lesson:1},{module:1,lesson:0}]).next,null);
});
test("lesson references are bounded integers",()=>{
 assert.deepEqual(parseLessonRef("1","0"),{module:1,lesson:0});
 for(const [m,l] of [["",""],["-1","0"],["1.5","0"],["20","0"],["0","30"],["a","0"],[null,"0"]])assert.equal(parseLessonRef(m,l),null);
 assert.equal(lessonExists(content,{module:1,lesson:1}),false);
 assert.equal(isSlug("curso-uno"),true);assert.equal(isSlug("../x"),false);
});
test("reads are private and writes are checked against the published version server-side",()=>{
 const sql=fs.readFileSync("supabase/migrations/20261025110000_published_course_reads.sql","utf8");
 assert.match(sql,/using\(user_id=\(select auth.uid\(\)\)\)/);
 assert.match(sql,/state='published'/);
 assert.ok(!/grant (select,)?insert[^;]*to authenticated/.test(sql));
 const server=fs.readFileSync("lib/published-courses-server.ts","utf8");
 assert.match(server,/\.eq\('state','published'\)/g);
 const route=fs.readFileSync("app/api/courses/read/route.ts","utf8");
 assert.match(route,/isTrustedBrowserRequest/);assert.match(route,/session\.user\.id/);
});
