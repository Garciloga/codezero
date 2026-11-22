import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {usageGuides} from '../lib/public-usage-guides.ts';
import {normalizeText} from '../lib/nara/site-brain.mjs';
import {ask,guideUrl} from './helpers/usage-guides-corpus.mjs';

const data=JSON.parse(readFileSync(new URL('../docs/nara/usage-guide-questions.json',import.meta.url),'utf8'));
const slugs=new Set(usageGuides.map(g=>g.slug));

test('the question set has about 100 real questions and every expected guide exists',()=>{
 assert.ok(data.cases.length>=100,`only ${data.cases.length} questions`);
 for(const c of data.cases){
  assert.ok(slugs.has(c.guide),`unknown guide ${c.guide}`);
  for(const other of c.alsoAccept??[])assert.ok(slugs.has(other),`unknown guide ${other}`);
  assert.match(c.question,/^¿.+\?$/);
 }
 assert.equal(new Set(data.cases.map(c=>normalizeText(c.question))).size,data.cases.length,'duplicate question');
});

test('every guide is exercised by at least one question',()=>{
 const covered=new Set(data.cases.map(c=>c.guide));
 assert.deepEqual(usageGuides.filter(g=>!covered.has(g.slug)).map(g=>g.slug),[]);
});

test('every question is still answered from its expected guide (fails if one stops being answered)',()=>{
 const failures=[];
 for(const c of data.cases){
  const a=ask(c.question);
  const accepted=[c.guide,...(c.alsoAccept??[])].map(guideUrl);
  if(a.status!=='grounded_excerpt')failures.push(`SIN RESPUESTA (${c.guide}): ${c.question}`);
  else if(!accepted.includes(a.sources[0].url))failures.push(`FUENTE ${a.sources[0].url} en lugar de ${c.guide}: ${c.question}`);
 }
 assert.deepEqual(failures,[]);
});

test('Prisma: my own point of no return stays in simulator guide; team results stay shared',()=>{
 const own=ask('¿Dónde veo el punto de no retorno de mi simulación en Prisma?');
 assert.equal(own.status,'grounded_excerpt');
 assert.equal(own.sources[0]?.url,guideUrl('simulador-prisma'));
 assert.match(own.answer,/punto de no retorno/i);

 const team=ask('¿Dónde veo los resultados del simulador de las personas de mi equipo?');
 assert.equal(team.status,'grounded_excerpt');
 assert.equal(team.sources[0]?.url,guideUrl('simulaciones-compartidas-prisma'));
});

test('out-of-scope and private questions still abstain',()=>{
 for(const q of data.mustAbstain){
  const a=ask(q);
  assert.equal(a.status,'insufficient_evidence',`«${q}» was answered with ${a.sources[0]?.url}`);
 }
});

test('how many questions are literal FAQ matches versus paraphrases (informational)',()=>{
 const faq=new Set(usageGuides.flatMap(g=>g.faqs.map(f=>normalizeText(f.q))));
 const literal=data.cases.filter(c=>faq.has(normalizeText(c.question))).length;
 console.log(`# ${data.cases.length} questions: ${literal} match an FAQ literally, ${data.cases.length-literal} are paraphrases`);
 assert.ok(data.cases.length-literal>=40,'the set must keep real paraphrases, not only FAQ copies');
});
