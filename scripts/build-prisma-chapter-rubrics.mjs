/** Authoring only: converts existing editorial notes into reviewable rubric
 * definitions. This never publishes a case, scores a person or approves a rubric. */
import {writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as editorial from '../lib/detroid/scenarios/editorial.ts';
import {CHAPTER_RELEASES,runtimeChapter} from '../lib/detroid/chapter-runtime.ts';
import {validateEvidenceMapping} from '../lib/detroid/evidence-candidates.ts';
const focus=[['diagnosis','communication','data'],['data','diagnosis','documentation'],['diagnosis','planning','data'],['diagnosis','data','planning'],['data','technical','documentation'],['prioritization','planning','communication'],['prioritization','planning','collaboration'],['planning','data','negotiation'],['technical','planning','documentation'],['technical','documentation','collaboration'],['data','diagnosis','documentation'],['collaboration','planning','prioritization'],['negotiation','communication','planning'],['communication','documentation','collaboration'],['diagnosis','data','planning'],['diagnosis','deescalation','planning'],['diagnosis','technical','documentation'],['diagnosis','data','planning'],['communication','diagnosis','negotiation'],['diagnosis','documentation','planning'],['planning','technical','collaboration'],['diagnosis','data','planning'],['planning','documentation','communication']];
const definitions=Object.values(editorial).flat().sort((a,b)=>a.chapterNumber-b.chapterNumber).map(e=>{
 const n=e.chapterNumber,release=CHAPTER_RELEASES.find(r=>r.chapter===n),scenario=runtimeChapter(release.scenarioId,2);
 const competencies=focus[n-2];
 if(!competencies.every(key=>e.role.competencyKeys.includes(key)))throw Error('FOCUS_OUTSIDE_EDITORIAL_CHAPTER_'+n);
 const mapping={scenarioId:scenario.id,scenarioVersion:2,caseFamilyKey:scenario.id,rubricVersion:'detroid-ch'+n+'-observations-v2',
  links:scenario.nodes.filter(node=>!node.terminal).map(node=>({nodeId:node.id,criterionKey:'ch'+n+'-'+node.id,competencies:[...competencies]}))};
 validateEvidenceMapping(scenario,mapping);
 const criteria=mapping.links.map(link=>{
  const note=e.decisionNotes.find(note=>note.nodeId===link.nodeId);if(!note)throw Error('MISSING_EDITORIAL_NOTE');
  return {nodeId:link.nodeId,criterionKey:link.criterionKey,criterion:note.competingInterests,
   evidenceToReview:[note.tradeoffs,note.delayedRisk],requiresHumanReview:true};
 });
 const terminalPairs=scenario.nodes.flatMap(node=>node.choices.filter(c=>scenario.nodes.some(next=>next.id===c.next&&next.terminal)).map(c=>({node:node.id,choice:c.id})));
 const content={chapter:n,title:e.title,activityKey:'detroid-ch'+String(n).padStart(2,'0')+'-evidence-v2',mapping,criteria,terminalPairs};
 return {...content,reviewStatus:'pending_human_approval',bindingHash:createHash('sha256').update(JSON.stringify({scenario,content})).digest('hex')};
});
writeFileSync(new URL('../lib/detroid/chapter-rubrics.ts',import.meta.url),'// Generated authoring definitions. Server/reviewer use only; never learner props.\nimport type {ChapterRubricDefinition} from \'./chapter-rubric-types.ts\';\nexport const CHAPTER_RUBRICS:readonly ChapterRubricDefinition[] = '+JSON.stringify(definitions,null,2)+';\n');
console.log('Prepared '+definitions.length+' chapter rubrics; none approved or published.');
