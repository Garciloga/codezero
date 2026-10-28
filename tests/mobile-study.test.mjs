import {test} from 'node:test';
import assert from 'node:assert/strict';
import {STUDY_SETTINGS,parseStudyEvents,validStudySettings,studyKind,studyRemindersEnabled} from '../lib/mobile-study.ts';
const e={id:'00000000-0000-4000-8000-000000000001',kind:'reflection',scope:'personal',day:'2026-10-25',at:1792886400000,body:{text:'Keep this reflection'}};
test('retained study events are scoped, bounded and strict without an expiry',()=>{
 assert.deepEqual(parseStudyEvents([e]),[e]);
 for(const invalid of [{...e,userId:'other'},{...e,day:'2026-02-31'},{...e,scope:'../other'},{...e,body:{text:'x'.repeat(2001)}},{...e,kind:'grade'},{...e,id:'fake'}])assert.equal(parseStudyEvents([invalid]),null);
 assert.equal(parseStudyEvents([e,e]),null);
 assert.ok(validStudySettings(STUDY_SETTINGS));
 assert.equal(validStudySettings({...STUDY_SETTINGS,goal:0}),false);
 assert.equal(validStudySettings({...STUDY_SETTINGS,timeZone:'not-a-zone'}),false);
 assert.equal(studyRemindersEnabled({}),false);assert.equal(studyKind('/mobile?studyKind=risk'),'risk');assert.equal(studyKind('//evil?studyKind=risk'),null);
});
