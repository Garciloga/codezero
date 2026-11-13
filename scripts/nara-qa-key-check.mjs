#!/usr/bin/env node
/**
 * Verifies, from YOUR machine, that SUPABASE_SECRET_KEY works against Garciloga QA.
 * Read-only (one GET), never prints the key, refuses non-QA URLs.
 *   GARCILOGA_NARA_SITE_BRAIN_ENABLED=1 NEXT_PUBLIC_SUPABASE_URL=https://lfbviwinvgcydgcpfezp.supabase.co \
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable> SUPABASE_SECRET_KEY=<secret> npm run nara:qa:key-check
 */
import {classifyKeyCheck,keyCheckPreconditions} from '../lib/nara/site-key-check.mjs';

const pre=keyCheckPreconditions(process.env);
if(!pre.ready){console.error('NOT READY:',pre.reason);process.exit(2);}
const base=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
const key=process.env.SUPABASE_SECRET_KEY;
const response=await fetch(base+'/rest/v1/nara_site_pages?select=url&limit=1',{
  headers:{apikey:key,Authorization:'Bearer '+key},signal:AbortSignal.timeout(15000)
}).catch(error=>{console.error('NETWORK ERROR:',error.message);process.exit(3);});
const result=classifyKeyCheck(response.status);
console.log(result.verdict+':',result.detail);
process.exit(result.ok?0:1);
