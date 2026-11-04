import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../',import.meta.url));
function run(code){
 const result=spawnSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',code],{cwd,encoding:'utf8',timeout:15000});
 assert.equal(result.status,0,result.stderr||result.stdout);
}
test('weighted score is reproducible from same position rubric and verified evidence',()=>{
 run(`import {parseTalentRubric,scoreTalentCandidate} from './lib/talent/on-demand-scoring.ts';
 const rubric=parseTalentRubric([{name:'Experiencia relevante',weight:40},{name:'Competencias técnicas',weight:35},{name:'Resolución de casos',weight:25}]);
 if(!rubric)throw Error('valid rubric rejected');
 const r=scoreTalentCandidate(rubric,[
 {name:'Experiencia relevante',score:90,evidence:'Tres entrevistas de situación y validación laboral'},
 {name:'Competencias técnicas',score:80,evidence:'Prueba práctica evaluada con rúbrica técnica'},
 {name:'Resolución de casos',score:70,evidence:'Ejercicio situacional observado y documentado'}
 ]);
 if(!r||r.weighted!==82||r.evidence.length!==3)throw Error('weighted computation failed');`);
});
test('rubric rejects discriminatory, duplicate and non-normalized weights',()=>{
 run(`import {parseTalentRubric} from './lib/talent/on-demand-scoring.ts';
 if(parseTalentRubric([{name:'Edad',weight:50},{name:'Excel',weight:50}]))throw Error('protected attribute accepted');
 if(parseTalentRubric([{name:'Capacidad técnica',weight:70},{name:'capacidad técnica',weight:30}]))throw Error('duplicate accepted');
 if(parseTalentRubric([{name:'Excel',weight:40},{name:'Casos',weight:40}]))throw Error('sum not 100 accepted');`);
});
test('candidate assessment rejects missing evidence and changed rubric',()=>{
 run(`import {scoreTalentCandidate} from './lib/talent/on-demand-scoring.ts';
 const rubric=[{name:'Ventas consultivas',weight:50},{name:'CRM',weight:50}];
 if(scoreTalentCandidate(rubric,[{name:'Ventas consultivas',score:100,evidence:''},{name:'CRM',score:100,evidence:'Aprobación por ejercicio observado en CRM'}]))throw Error('empty evidence accepted');
 if(scoreTalentCandidate(rubric,[{name:'Different',score:80,evidence:'Prueba con criterio incompleto y sin relación'},{name:'CRM',score:80,evidence:'Competencia validada en ejercicio técnico'}]))throw Error('mismatched criterion accepted');`);
});
