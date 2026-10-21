import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

// Issue #86: levels are unique per (course_id, level_number), so a bare level
// number never identifies a level on its own.
test('level-number lookups are scoped to the core course',()=>{
  for(const path of ['app/learn/[level]/page.tsx','app/learn/[level]/[lesson]/page.tsx','app/learn/[level]/project/page.tsx',
                     'app/learn/[level]/exam/page.tsx','app/dashboard/page.tsx','app/diplomas/[level]/page.tsx']){
    const src=read(path);
    const lookups=src.split('from("levels")').slice(1);
    assert.ok(lookups.length>0,path+' no longer reads levels');
    for(const tail of lookups)
      assert.ok(tail.slice(0,260).includes('.eq("course_id", await coreCourseId('),path+' reads levels without course identity');
  }
  const learning=read('lib/learning.ts');
  assert.ok(learning.includes('export const CORE_COURSE_SLUG = "codezero"'));
  assert.ok(learning.includes('.eq("course_id", courseId)'),'passed levels must come from the core course only');
});

test('level APIs authorize with the course of the resolved content',()=>{
  const access=read('lib/access.ts');
  assert.ok(access.includes('canAccessLevel(userId: string, levelNumber: number, courseId: number)'));
  assert.ok(access.includes('if (courseId !== (await coreCourseId(supabase))) return false;'),'other courses must fail closed');
  for(const path of ['app/api/lessons/complete/route.ts','app/api/exercises/submit/route.ts','app/api/projects/submit/route.ts','app/api/exams/submit/route.ts'])
    assert.ok(read(path).includes('canAccessLevel(user.id, levelNumber, courseId)'),path);
  const exam=read('app/api/exams/submit/route.ts');
  assert.ok(!exam.includes('.eq("level_number", levelNumber)'),'exam lessons must come from the exam level id');
  assert.equal((exam.match(/\.eq\("level_id", levelId\)/g)??[]).length,2);
});
