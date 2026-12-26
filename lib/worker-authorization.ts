import 'server-only';
import {timingSafeEqual} from 'node:crypto';
/** Vercel daily cron and the scoped Supabase scheduler share no client-visible credential. */
export function workerAuthorized(req:Request){
 const actual=Buffer.from(req.headers.get('authorization')??'');
 return [process.env.CRON_SECRET,process.env.GARCILOGA_BLOCK_A_WORKER_SECRET_20261021].some(secret=>{if(!secret||secret.length<16)return false;const expected=Buffer.from('Bearer '+secret);return actual.length===expected.length&&timingSafeEqual(actual,expected)});
}
