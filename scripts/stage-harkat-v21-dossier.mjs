// Explicit local staging only. No server, network, campaign, or publication.
import {readFile, mkdir, copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {dirname} from 'node:path';
import {constants} from 'node:fs';
const root=new URL('../',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('assets/harkat-commercial/dossier-v21-review.json',root),'utf8'));
if(manifest.status!=='internal_review_only'||manifest.sendEnabled!==false||manifest.approvedForExternalDistribution!==false)throw Error('DOSSIER_REVIEW_REQUIRED');
if(process.argv.length!==3)throw Error('Usage: node scripts/stage-harkat-v21-dossier.mjs /path/to/Garciloga_Dossier_Comercial_v2.1.pdf');
const bytes=await readFile(process.argv[2]);
if(bytes.length!==manifest.bytes||bytes.subarray(0,5).toString()!=='%PDF-'||createHash('sha256').update(bytes).digest('hex')!==manifest.sha256)throw Error('DOSSIER_HASH_MISMATCH');
const target=fileURLToPath(new URL('assets/harkat-commercial/review/Garciloga_Dossier_Comercial_v2.1.pdf',root));
await mkdir(dirname(target),{recursive:true});
try {await copyFile(process.argv[2],target,constants.COPYFILE_EXCL);}
catch(e){if(e.code!=='EEXIST')throw e;}
const saved=await readFile(target);
if(saved.length!==manifest.bytes||createHash('sha256').update(saved).digest('hex')!==manifest.sha256)throw Error('DOSSIER_TARGET_CONFLICT');
console.log('DOSSIER_STAGED_FOR_INTERNAL_REVIEW_ONLY');
