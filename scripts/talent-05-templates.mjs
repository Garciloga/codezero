// Deterministic, offline extraction. Published keys are the only allowlist.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
const read = p => readFileSync(p, 'utf8');
const catalog = JSON.parse(read('lib/position-curricula/published.json'));
const training = read('lib/role-training-content.ts');
const competencies = new Map([...training.matchAll(/\['([^']+)','[^']+',\[([^\]]+)\]/g)].map(m => [m[1], [...m[2].matchAll(/'([^']+)'/g)].map(x => x[1])]));
const cs = JSON.parse(read('lib/position-curricula/customer-success.json'));
const applications = JSON.parse(read('lib/position-curricula/cs-lesson-applications.json'));
const transfers = JSON.parse(read('lib/position-curricula/exam-transfer.json'));
const templates = catalog.map(program => {
  const path = program.key === 'customer_success' ? 'lib/position-curricula/customer-success.json' : `lib/position-curricula/roles/${program.key}.json`;
  const raw = read(path), data = JSON.parse(raw);
  const levels = program.key === 'customer_success' ? cs : data.levels;
  const criteria = levels.map(level => {
    const lesson = level.lessons?.[0];
    const key = lesson?.key ?? `position-cs-l${level.number}-1`;
    const application = applications.find(a => a.key === key);
    const localized = lesson?.localized.es;
    const source = lesson?.sharedSource ?? level.source;
    const objective = localized?.learningObjective ?? application?.rule.es;
    const observable = localized?.exercise2.prompt ?? application?.evidence.es;
    if (!objective || !observable || !competencies.has(source)) throw Error(`Missing official source: ${key}/${source}`);
    return {id:key, title:localized?.title ?? level.topics[0].es, competencies:competencies.get(source),
      complexity:level.number <= 5 ? 'fundamental' : level.number <= 10 ? 'applied' : 'strategic', level:level.number,
      weight:1, objective, observable,
      question:localized ? `${localized.case}\n${localized.exercise2.prompt}` : `${application.rule.es}\nPresenta: ${application.evidence.es}`,
      anchors:[`Identifica elementos de: ${objective}; no aporta todavía ${observable}`,
        `Aplica con guía: ${objective}; presenta parcialmente ${observable}`,
        `Aplica sin ayuda: ${objective}; presenta ${observable} con evidencia y justificación`,
        `Además contrasta alternativas y una nueva restricción al presentar ${observable}`],
      knowledgeCheck:localized ? {...localized.exercise1,sourcePath:path} :
        {...transfers[level.number-1][0].es,correctIndex:0,sourcePath:'lib/position-curricula/exam-transfer.json'},
      source:{path, key, activity:source, level:level.number}};
  });
  const sourceDigest = createHash('sha256').update(raw).update(training).update(program.key === 'customer_success' ? read('lib/position-curricula/cs-lesson-applications.json')+read('lib/position-curricula/exam-transfer.json') : '').digest('hex');
  return {program:program.key,title:program.title,version:`official-1-${sourceDigest.slice(0,12)}`,sourceDigest,
    editorialReview:'pending',weighting:'Equal initial weights; authorized staff may publish a new version.',criteria};
});
const output = JSON.stringify(templates,null,2)+'\n';
const target='lib/talent/assessment/official-templates.json';
if(process.argv.includes('--check')) {
  if(read(target)!==output) throw Error('Official template snapshot has drifted');
} else {mkdirSync('lib/talent/assessment',{recursive:true});writeFileSync(target,output);}
console.log(`${templates.length} official templates / ${templates.reduce((n,t)=>n+t.criteria.length,0)} observable criteria`);
