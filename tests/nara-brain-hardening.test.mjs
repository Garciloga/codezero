import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {issueFeedbackReceipt,verifyFeedbackReceipt} from '../lib/nara/feedback-receipt.ts';
import {redactQuestionForMemory} from '../lib/nara/question-memory.mjs';
import {summarizeFeedback,describeKnowledge,summarizeIndex,selfKnowledgeIntent} from '../lib/nara/self-knowledge.mjs';

test('receipts are time-bound, user-bound and do not contain user identifiers',()=>{
  process.env.SUPABASE_SECRET_KEY='test-only-secret'.repeat(3);
  const now=Date.now(),source='https://garciloga.com/guias/pedir-vacaciones';
  const token=issueFeedbackReceipt(source,'private-user',now);
  assert.ok(verifyFeedbackReceipt(token,source,'private-user',now));
  assert.equal(verifyFeedbackReceipt(token,source,'other-user',now),null);
  assert.equal(verifyFeedbackReceipt(token,null,'private-user',now),null);
  assert.equal(verifyFeedbackReceipt(token,source,'private-user',now+600000),null);
  assert.doesNotMatch(Buffer.from(token.split('.')[0],'base64url').toString(),/private-user/);
});

test('unknown lowercase names, organizations and unicode cannot enter learning text',()=>{
  for(const secret of ['pedro','juan','hernandez','acmecorp','张伟','foobarabc','galo850101abc']){
    const memory=redactQuestionForMemory(`como cancelo las notificaciones de ${secret}`);
    assert.ok(!memory.text.includes(secret),memory.text);
  }
});

test('self-knowledge answers the required intents and distinguishes utility from accuracy',()=>{
  for(const q of ['que temas puedes resolver','que paginas tienes indexadas','cuando se actualizaron tus fuentes','como evaluas la calidad de tus respuestas'])
    assert.equal(selfKnowledgeIntent(q),'sabes');
  const now=Date.now();
  const feedback=summarizeFeedback([
    {vote_day:new Date(now).toISOString().slice(0,10),helpful_count:20},
    {vote_day:'invalid',helpful_count:10000},
    {vote_day:'2999-01-01',helpful_count:10000}
  ],{now});
  assert.equal(feedback.total,20);
  const index=summarizeIndex([{url:'https://garciloga.com/planes',title:'Planes',last_checked_at:null}]);
  const answer=describeKnowledge('sabes',{index,feedback}).answer;
  assert.match(answer,/no una medición de precisión/);
  assert.match(answer,/sin fecha válida/);
});

test('local PostgreSQL: retention, repeat counts, permission boundaries and rollback',async()=>{
  const db=new PGlite();
  try{
    await db.exec('CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;');
    const migration=await readFile(new URL('../supabase/migrations/20261116120000_nara_own_brain_memory.sql',import.meta.url),'utf8');
    await db.exec(migration);
    await db.query("SELECT nara_record_unanswered($1,$2)",['como cancelo notificaciones','sin_respuesta']);
    await db.query("SELECT nara_record_unanswered($1,$2)",['como cancelo notificaciones','sin_respuesta']);
    assert.equal((await db.query('SELECT times_asked FROM nara_question_memory')).rows[0].times_asked,2);
    await db.exec("UPDATE nara_question_memory SET first_seen_on=current_date-90; INSERT INTO nara_source_votes(source_url,vote_day,helpful_count) VALUES('none',current_date-90,2);");
    await db.exec('SELECT nara_purge_expired_memory();');
    for(const table of ['nara_question_memory','nara_source_votes'])
      assert.equal((await db.query(`SELECT count(*)::int AS n FROM ${table}`)).rows[0].n,0);
    await db.exec("SELECT nara_record_unanswered('bad@email example here','sin_respuesta');");
    assert.equal((await db.query('SELECT count(*)::int AS n FROM nara_question_memory')).rows[0].n,0);
    for(const role of ['anon','authenticated']){
      await db.exec(`SET ROLE ${role};`);
      await assert.rejects(db.exec('SELECT * FROM nara_question_memory;'),/permission denied/);
      await assert.rejects(db.exec("SELECT nara_record_vote('none',true);"),/permission denied/);
      await db.exec('RESET ROLE;');
    }
    await db.exec(await readFile(new URL('../supabase/rollbacks/20261116120000_nara_own_brain_memory.down.sql',import.meta.url),'utf8'));
    await db.exec(migration);
  }finally{await db.close();}
});
