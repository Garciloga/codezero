import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {parseStaffImportCsv}=loadTs('lib/future-modules/staff-import-csv.ts');
const fields='externalEmployeeId,email,teamCode,positionKey';
const row='employee_1,a@example.com,TEAM_A,customer_success';
test('UTF-8 BOM, Windows line endings and exact four-column header',()=>{
 const r=parseStaffImportCsv('\uFEFF'+fields+'\r\n'+row+'\r\n');
 assert.equal(r.ok,true);
 assert.deepEqual(r.rows,[{externalEmployeeId:'employee_1',email:'a@example.com',
  teamCode:'TEAM_A',positionKey:'customer_success'}]);
});
test('columns may be reordered but header names cannot be repeated or omitted',()=>{
 const reordered='email,teamCode,positionKey,externalEmployeeId\n'+
    'a@example.com,TEAM_A,customer_success,employee_1';
 assert.equal(parseStaffImportCsv(reordered).rows[0].externalEmployeeId,'employee_1');
 for(const input of [
  'email,email,teamCode,positionKey\n'+row,
  'email,teamCode,role,externalEmployeeId\n'+row,
  '"email ","teamCode","positionKey","externalEmployeeId"\n'+row,
 ])assert.equal(parseStaffImportCsv(input).reason,'INVALID_HEADER');
});
test('strict CSV quotes and escaped double quotes retain exact content for server validation',()=>{
 const input=fields+'\n'+'"employee_1","a@example.com","TEAM ""A""","customer_success"';
 const r=parseStaffImportCsv(input);
 assert.equal(r.ok,true);assert.equal(r.rows[0].teamCode,'TEAM "A"');
 assert.equal(parseStaffImportCsv(fields+'\n"unterminated,email,TEAM,cs').reason,'INVALID_CSV');
 assert.equal(parseStaffImportCsv(fields+'\n"employee_1"x,a@example.com,TEAM,cs').reason,'INVALID_CSV');
 assert.equal(parseStaffImportCsv(fields+'\n"employee\n_1",a@example.com,TEAM,cs').reason,'INVALID_CSV');
});
test('no missing or extra columns and no mid-file blank rows',()=>{
 assert.equal(parseStaffImportCsv(fields+'\nemployee_1,a@example.com,TEAM').reason,'INVALID_ROW');
 assert.equal(parseStaffImportCsv(fields+'\n'+row+',surprise').reason,'INVALID_ROW');
 assert.equal(parseStaffImportCsv(fields+'\n'+row+'\n\n'+row).reason,'INVALID_ROW');
 assert.equal(parseStaffImportCsv(fields+'\n').reason,'NO_ROWS');
});
test('row count and byte-oriented safety bound reject oversized files',()=>{
 const input=fields+'\n'+Array.from({length:101},(_,i)=>'employee_'+i+',x'+i+'@example.com,TEAM_A,customer_success').join('\n');
 assert.equal(parseStaffImportCsv(input).reason,'TOO_MANY_ROWS');
 assert.equal(parseStaffImportCsv('x'.repeat(48001)).reason,'FILE_TOO_LARGE');
});
test('parsing is read-only and does not sanitize dangerous identity values silently',()=>{
 const input=fields+'\n"=cmd",a@example.com,TEAM_A,customer_success';
 const r=parseStaffImportCsv(input);
 assert.equal(r.ok,true);assert.equal(r.rows[0].externalEmployeeId,'=cmd');
 // The canonical previewStaffImport rejects formulas. The CSV parser cannot
 // silently mutate such a value into an allegedly valid identifier.
});
