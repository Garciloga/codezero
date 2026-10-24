import test from 'node:test';
import assert from 'node:assert/strict';
import {parseCourseContent} from '../lib/course-editorial.ts';
import {prerequisitesFromForm,prerequisitesToForm,unmetPrerequisites} from '../lib/course-prerequisites.ts';
import {courseProgress} from '../lib/published-courses.ts';
const lesson={title:'Lección',body:'Un contenido académico suficientemente largo.',minutes:5};
const content={title:'Curso de prueba',summary:'Un resumen suficientemente largo.',audience:'Todos',modules:[{title:'Módulo',lessons:[lesson,lesson,lesson]}]};
const a={module:0,lesson:0},b={module:0,lesson:1},c={module:0,lesson:2};
const rules=[{...b,requires:[a]},{...c,requires:[b]}];
test('versioned prerequisite form round-trips and leaves legacy content unchanged',()=>{
 assert.deepEqual(prerequisitesFromForm(prerequisitesToForm(rules)),rules);
 assert.deepEqual(parseCourseContent(content),content);
 assert.deepEqual(parseCourseContent({...content,prerequisites:[]}),content);
 assert.deepEqual(parseCourseContent({...content,prerequisites:rules}).prerequisites,rules);
});
test('reject cycles, forward/self/cross-course/missing references, duplicates and malformed input',()=>{
 for(const prerequisites of [null,{},[{...a,requires:[c]}],[{...b,requires:[b]}],[{...b,requires:[a,a]}],
 [{...b,requires:[a]},{...b,requires:[a]}],[{...c,requires:[{module:4,lesson:0}]}],[{...c,requires:[{courseId:'other'}]}],
 [{...b,requires:[]}],[{...b,requires:[{module:-1,lesson:0}]}]])assert.equal(parseCourseContent({...content,prerequisites}),null);
 for(const input of ['1.2 <- 1.1,','1.2 <- 0.1','1.2 <- other-course','1.2 <- 1.1 <- 1.1',null])assert.equal(prerequisitesFromForm(input),null);
});
test('gates use only the supplied learner/version reads, including transitive ancestors',()=>{
 const course={...content,prerequisites:rules};
 assert.deepEqual(unmetPrerequisites(course,c,[]),[b,a]);
 assert.deepEqual(unmetPrerequisites(course,c,[a]),[b]);
 assert.deepEqual(unmetPrerequisites(course,c,[a,b]),[]);
 assert.deepEqual(unmetPrerequisites(course,c,[b,c]),[a]);
 assert.equal(courseProgress(course,[b,c]).read,0);
 assert.equal(courseProgress(course,[a,b,c]).percent,100);
});
