import {spawnSync} from 'node:child_process';
const tests=['detroid-chapter-runtime','detroid-chapter-academic-db','team-peer-progress-privacy','leadership-progress','detroid-reconciled-candidate-contract'].map(n=>'tests/'+n+'.test.mjs');
for(const args of [['--test','--test-concurrency=2',...tests],['scripts/detroid-laboratory-db-check.mjs']]){
 const r=spawnSync(process.execPath,args,{stdio:'inherit'});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status??1);
}
