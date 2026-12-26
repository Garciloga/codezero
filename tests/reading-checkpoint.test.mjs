import test from 'node:test';
import assert from 'node:assert/strict';
import {parseAcademicCheckpointForm} from '../lib/academic-checkpoint-input.mjs';
import {readingCopy} from '../lib/localization/reading-checkpoint.ts';
test('reading marker rejects forged identity, duplicate fields, invalid ids and academic completion',()=>{
 for(const fields of [[['lesson_id','1'],['reading_percent','100']],[['lesson_id','1'],['reading_percent','50'],['user_id','other']],[['lesson_id','1'],['lesson_id','2'],['reading_percent','50']],[['lesson_id','1e2'],['reading_percent','50']],[['lesson_id','1'],['reading_percent','-1']],[['lesson_id','1'],['reading_percent','50.2']]]){
  assert.equal(parseAcademicCheckpointForm(new URLSearchParams(fields)),null);
 }
 assert.deepEqual(parseAcademicCheckpointForm(new URLSearchParams({lesson_id:'12',reading_percent:'99'})),{lessonId:12,readingPercent:99});
});
test('reading recovery, saving and failures have copy in four languages',()=>{
 for(const locale of ['es','en','pt','fr'])for(const value of Object.values(readingCopy[locale]))assert.ok(value.length>3);
});
