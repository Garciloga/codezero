import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {OFFICIAL_TEMPLATES,officialTemplate,validateRubric,validateReview,report,preliminary,compare} from '../lib/talent/assessment/domain.ts';
import {validateDocument} from '../lib/talent/assessment/documents.ts';
import {ICalendarAdapter} from '../lib/talent/assessment/calendar.ts';
const t=officialTemplate('customer_success');
const id='00000000-0000-4000-8000-000000000001';
const obs=(criterion,score=3)=>({criterionId:criterion.id,response:'Respuesta observada',notes:'Interno',justification:'Evidencia registrada',score,evidenceIds:[]});
const review={status:'human_validated',recommendation:'Revisar con una persona',observations:t.criteria.map(c=>obs(c))};
test('exactly the nine published programs with pinned curriculum provenance',()=>{
  const published=JSON.parse(readFileSync('lib/position-curricula/published.json','utf8'));
  assert.deepEqual(OFFICIAL_TEMPLATES.map(t=>({key:t.program,title:t.title})),published);
  for(const template of OFFICIAL_TEMPLATES){
    assert.equal(template.criteria.length,15);
    assert.equal(template.editorialReview,'pending');
    validateRubric(template);
    for(const c of template.criteria){
      const source=JSON.parse(readFileSync(c.source.path,'utf8'));
      assert.equal(c.source.key,c.id);
      if(template.program==='customer_success') {
        const applications=JSON.parse(readFileSync('lib/position-curricula/cs-lesson-applications.json','utf8'));
        assert.equal(c.observable,applications.find(a=>a.key===c.id).evidence.es);
      }else{
        const lesson=source.levels.flatMap(l=>l.lessons).find(l=>l.key===c.id);
        assert.equal(c.objective,lesson.localized.es.learningObjective);
        assert.equal(c.observable,lesson.localized.es.exercise2.prompt);
      }
    }
  }
  assert.throws(()=>officialTemplate('experimental_prisma_position'));
});
test('invalid rubrics cannot introduce competencies or lose provenance',()=>{
  for(const patch of [{weight:0},{weight:NaN},{weight:-1},{competencies:['invented']},{anchors:['one']},{source:{path:'fake'}}]){
    const r=structuredClone(t);Object.assign(r.criteria[0],patch);assert.throws(()=>validateRubric(r));
  }
  assert.throws(()=>validateRubric({...t,sourceDigest:'fake'}));
  const duplicate=structuredClone(t);duplicate.criteria[1]=duplicate.criteria[0];
  assert.throws(()=>validateRubric(duplicate));
  const next=structuredClone(t);next.version='human-edited-v2';next.criteria[0].weight=5;next.criteria[0].observable+='; revisión autorizada';
  assert.equal(validateRubric(next).version,'human-edited-v2');
  assert.equal(t.criteria[0].weight,1);
});
test('missing evidence stays unobserved, never a failing score',()=>{
  const draft=preliminary(t,[]);
  const result=report(t,draft);
  assert.equal(result.score,null);assert.equal(result.coverage,0);
  assert.equal(result.unobserved.length,15);assert.equal(result.gaps.length,0);
  assert.equal(result.status,'preliminary');
  assert.ok(!JSON.stringify(result).includes('"rejected"'));
});
test('weighted results, strengths, gaps and coverage are derived only from observations',()=>{
  const rubric=structuredClone(t);rubric.criteria=rubric.criteria.slice(0,3);rubric.criteria[0].weight=3;
  const r=preliminary(rubric,[obs(rubric.criteria[0],4),obs(rubric.criteria[1],1)]);
  const out=report(rubric,r);
  assert.equal(out.score,3.25);assert.equal(out.coverage,.8);
  assert.deepEqual(out.strengths,[rubric.criteria[0].id]);
  assert.deepEqual(out.gaps,[rubric.criteria[1].id]);
  assert.deepEqual(out.unobserved,[rubric.criteria[2].id]);
});
test('human validation requires explicit coverage, recommendation and justification',()=>{
  assert.equal(validateReview(t,review).status,'human_validated');
  for(const patch of [{score:NaN},{score:0},{score:2.1},{score:5},{response:'',evidenceIds:[]},{justification:''},{criterionId:'invented'},{evidenceIds:['bad']}])
    assert.throws(()=>validateReview(t,{...review,observations:review.observations.map((o,i)=>i?o:{...o,...patch})}));
  assert.throws(()=>validateReview(t,{...review,recommendation:''}));
  assert.throws(()=>validateReview(t,{...review,observations:review.observations.slice(1)}));
  assert.throws(()=>validateReview(t,{...review,status:'rejected'}));
});
test('automatic knowledge scoring is preliminary and cannot infer observable skills',()=>{
  const correct=t.criteria[0].knowledgeCheck.correctIndex;
  const r=preliminary(t,[{...obs(t.criteria[0],null),answerIndex:correct}]);
  const result=report(t,r);
  assert.equal(result.automaticPreliminary.score,100);
  assert.equal(result.automaticPreliminary.status,'preliminary');
  assert.equal(result.score,null);assert.equal(result.unobserved.length,15);
  assert.equal(report(t,preliminary(t,[{...obs(t.criteria[0],null),answerIndex:(correct+1)%3}])).automaticPreliminary.score,0);
  assert.throws(()=>validateReview(t,preliminary(t,[{...obs(t.criteria[0],null),answerIndex:100}])));
});
test('comparison requires distinct candidates in the same vacancy and immutable rubric',()=>{
  const first={applicationId:'a',vacancyId:'v',rubricId:'r',rubric:t,review};
  const second={...first,applicationId:'b'};
  assert.deepEqual(compare([second,first]).map(x=>x.applicationId),['b','a']);
  assert.throws(()=>compare([first,first]));
  assert.throws(()=>compare([first,{...second,vacancyId:'other'}]));
  assert.throws(()=>compare([first,{...second,rubricId:'other'}]));
});
test('document size, signature, encoding, MIME and filenames are validated',()=>{
  const text=validateDocument(Buffer.from('evidencia'),'text/plain','evidencia.txt');
  assert.equal(text.byte_size,9);assert.equal(text.sha256.length,64);
  assert.equal(Buffer.from(text.content_base64,'base64').toString(),'evidencia');
  validateDocument(Buffer.from('%PDF-1.7\nfixture'),'application/pdf','test.pdf');
  for(const [bytes,mime,name] of [
    [Buffer.from('<script>'),'application/pdf','bad.pdf'],
    [Buffer.from('hello'),'text/html','bad.html'],
    [Buffer.from([0]),'text/plain','bad.txt'],
    [Buffer.alloc(0),'text/plain','empty.txt'],
    [Buffer.alloc(5242881),'text/plain','big.txt'],
    [Buffer.from('hi'),'text/plain','../path.txt'],
    [Buffer.from('hi'),'text/plain','bad\nname.txt'],
  ])assert.throws(()=>validateDocument(bytes,mime,name));
});
test('calendar adapter preserves UTC and cancellation without personal information',()=>{
  const adapter=new ICalendarAdapter();
  const ics=adapter.render([{id,scheduled_at:'2026-11-05T10:00:00-06:00',duration_minutes:45,status:'cancelled'}]);
  assert.match(ics,/DTSTART:20261105T160000Z/);
  assert.match(ics,/DTEND:20261105T164500Z/);
  assert.match(ics,/STATUS:CANCELLED/);
  assert.ok(!ics.includes('candidate'));assert.ok(ics.endsWith('\r\n'));
  assert.throws(()=>adapter.render([{id,scheduled_at:'invalid',duration_minutes:45,status:'scheduled'}]));
});
