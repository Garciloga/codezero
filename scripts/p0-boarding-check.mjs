/** Local, read-only release inventory. Never deploys or mutates a database. */
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {assessP0Boarding,BOARDING_DELIVERABLES} from '../lib/detroid/p0-integration-gates.ts';
const root='docs/releases/p0-prisma-mobile-support-20261028/';
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const revision=git('rev-parse','HEAD'),branch=git('branch','--show-current');
const tasks=JSON.parse(readFileSync(root+'tasks.json','utf8'));
const rows=Object.entries(tasks).map(([p0,items])=>({p0,
 development:100*items.filter(x=>x.developed).length/items.length,
 integration:100*items.filter(x=>x.integrated).length/items.length,
 pending:items.filter(x=>!x.developed||!x.integrated).map(x=>x.task)}));
const all=Object.values(tasks).flat(),required=['PLAN','INVENTORY','INTEGRATION','SECURITY','ACADEMIC-EVIDENCE','MOBILE','SUPPORT','MIGRATIONS','CHECKPOINT','PENDING-QA','ROLLBACK'];
const documentation=required.every(name=>existsSync(root+name+'.md'));
const records=BOARDING_DELIVERABLES.map(deliverable=>({deliverable,revision,reference:root+'CHECKPOINT.md',
 complete:deliverable==='code'?all.every(x=>x.developed):deliverable==='integration'||deliverable==='contracts'?all.every(x=>x.integrated):
 deliverable==='branch'?branch==='integration/p0-prisma-mobile-support-20261028':deliverable==='draft_pr'?!!process.env.GARCILOGA_CANDIDATE_DRAFT_PR:documentation}));
const assessment=assessP0Boarding(revision,records);
console.log(JSON.stringify({revision,branch,dirty:!!git('status','--porcelain'),rows,assessment},null,2));
process.exitCode=assessment.readyForBoarding?0:2;
