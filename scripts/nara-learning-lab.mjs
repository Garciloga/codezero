#!/usr/bin/env node
// Offline, deterministic scorecard with no network, user data, or external dependencies.
import {NARA_LAB_SCENARIOS} from '../data/nara-learning-scenarios.mjs';
import {evaluateNaraLab} from '../lib/nara-learning-lab.mjs';
const report=evaluateNaraLab(NARA_LAB_SCENARIOS);
if(!report){process.stderr.write('Invalid Nara learning corpus\n');process.exitCode=2;}
else {
 process.stdout.write(JSON.stringify(report,null,2)+'\n');
 if(report.failed>0)process.exitCode=1;
}
