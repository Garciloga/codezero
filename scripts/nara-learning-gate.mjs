#!/usr/bin/env node
// No external service or real customer data: offline synthetic gate.
import {auditNaraSyntheticReadiness} from '../lib/nara-learning-quality-gate.mjs';
const report=auditNaraSyntheticReadiness();
process.stdout.write(JSON.stringify(report,null,2)+'\n');
if(!report.syntheticGatePassed)process.exitCode=1;
