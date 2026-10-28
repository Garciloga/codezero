// Detroid isolated certification gate. Never connects to production or remote QA.
// Run source-only contracts without dependencies:
//   node scripts/detroid-dba-gate.mjs --contracts-only
// Full runner (after npm ci):
//   node scripts/detroid-dba-gate.mjs
// Optional independent PG requires a dedicated EMPTY localhost detroid_test_* DB.
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const contracts=[
 'tests/detroid-dba-migration-contract.test.mjs',
 'tests/detroid-dba-preflight-contract.test.mjs',
 'tests/detroid-dba-upgrade-routing.test.mjs',
 'tests/detroid-dba-disposable-runner-contract.test.mjs',
 'tests/detroid-dba-windows-line-endings.test.mjs',
 'tests/detroid-dba-history-reconciliation.test.mjs',
 'tests/detroid-dba-crossfront-integration.test.mjs'
];
const databaseTests=[
 'tests/detroid-attempt-store.test.mjs',
 'tests/detroid-attempt-list.test.mjs',
 'tests/detroid-academic-evidence.test.mjs',
 'tests/detroid-dba-existing-qa-upgrade.test.mjs'
];
function run(args){
 const result=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status??1);
}
run(['--test',...contracts]);
if(process.argv.includes('--contracts-only')){
 console.log('PASS: source contracts only. PGlite and independent PostgreSQL NOT RUN.');
}else{
 try{require.resolve('@electric-sql/pglite')}
 catch{throw Error('PGlite missing: run npm ci in the isolated repository checkout, or --contracts-only');}
 run(['--test',...databaseTests]);
 if(process.env.DETROID_PG_TEST_DSN||process.env.DETROID_PG_TEST_DISPOSABLE){
  if(!process.env.DETROID_PG_TEST_DSN||process.env.DETROID_PG_TEST_DISPOSABLE!=='YES')
   throw Error('Both DETROID_PG_TEST_DSN and DETROID_PG_TEST_DISPOSABLE=YES required');
  run(['scripts/detroid-postgres-concurrency-check.mjs']);
 }else{
  console.log('PASS: source contracts and PGlite. Independent PostgreSQL NOT RUN (no disposable DB configured).');
 }
}
