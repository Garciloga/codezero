import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Explicitly scoped review. No finance, billing, email or iOS test files.
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const include=/academ|assessment|draft.course|enterprise|company|people|onboarding|learning|workspace|android|mobile|offline|certificate|role.training|localization|recorrido|support|translation/;
const exclude=/finance|finops|fiscal|stripe|billing|payment|invoice|email|ios|notification/;
const files=fs.readdirSync(path.join(root,'tests')).filter(name=>name.endsWith('.test.mjs')&&include.test(name)&&!exclude.test(name)).sort().map(name=>'tests/'+name);
if(!files.length)throw Error('No review tests selected');
console.log(`Review scope: ${files.length} test files; finance/email/iOS files excluded.`);
const result=spawnSync(process.execPath,['--test','--test-concurrency=2',...files],{cwd:root,stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
