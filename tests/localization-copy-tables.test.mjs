import test from 'node:test';
import assert from 'node:assert/strict';
import {translatedTableKeys,authoredStrings} from '../scripts/localization-audit.mjs';

const table=rows=>`const COPY:Readonly<Record<string,Row>>={${rows}};`;
test('complete rows count as translated in both table shapes',()=>{
 assert.deepEqual([...translatedTableKeys('a.ts',table(`'Guardar para después':['Save for later','Salvar para depois','Enregistrer pour plus tard'],'Volver a la lista':{en:'Back to list',pt:'Voltar à lista',fr:'Retour à la liste'}`))],['Guardar para después','Volver a la lista']);
});
test('missing, empty or computed translations and lost placeholders stay pending',()=>{
 for(const row of [`'Guardar para después':['Save for later','Salvar para depois']`,`'Guardar para después':['Save for later','','Enregistrer']`,`'Guardar para después':['Save for later',pt,'Enregistrer']`,`'Guardar para después':{en:'Save',pt:'Salvar'}`,`'Guardar {x} para después':['Save {x}','Salvar','Enregistrer {x}']`]){
  assert.equal(translatedTableKeys('a.ts',table(row)).size,0,row);
  const strings=authoredStrings('a.ts',table(row));assert.ok(strings.some(s=>s.startsWith('Guardar')),row);
 }
});
test('ordinary objects are not copy tables',()=>{
 assert.equal(translatedTableKeys('a.ts',`const opciones={'Guardar para después':['a','b','c']};`).size,0);
});
