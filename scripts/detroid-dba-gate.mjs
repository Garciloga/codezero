// Isolated local certification gate: no Supabase remote operations and no deployment.
// Run with 'node scripts/detroid-dba-gate.mjs' after npm ci.
// Optional independent PostgreSQL runner requires explicit local disposable DB vars.
import {spawnSync} from 'node:child_process';

const tests=[
 'tests/detroid-attempt-store.test.mjs',
 'tests/detroid-attempt-list.test.mjs',
 'tests/detroid-academic-evidence.test.mjs',
 'tests/detroid-dba-migration-contract.test.mjs',
 'tests/detroid-dba-preflight-contract.test.mjs',
 'tests/detroid-dba-existing-qa-upgrade.test.mjs',
 'tests/detroid-dba-upgrade-routing.test.mjs'
];

function run(args){
 const result=spawnSync(process.execPath,args,{stdio:'inherit',env:process.env});
 if(result.error)throw result.error;
 if(result.status!==0)process.exit(result.status??1);
}

run(['--test',...tests]);
if(process.env.DETROID_PG_TEST_DSN||process.env.DETROID_PG_TEST_DISPOSABLE){
 if(!process.env.DETROID_PG_TEST_DSN||process.env.DETROID_PG_TEST_DISPOSABLE!=='YES'){
  throw Error('Both DETROID_PG_TEST_DSN and DETROID_PG_TEST_DISPOSABLE=YES required');
 }
 run(['scripts/detroid-postgres-concurrency-check.mjs']);
}else{
 console.log('PASS: PGlite gate; isolated multi-connection PostgreSQL check NOT RUN (no disposable test DB configured).');
}
