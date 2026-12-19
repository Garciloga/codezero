import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const scheduleFields = [[0,59],[0,23],[1,31],[1,12],[0,6]];
export function fieldMatches(field, value, min, max) {
  if (field === '*') return true;
  if (/^\*\/\d+$/.test(field)) {
    const step = Number(field.slice(2));
    if (step < 1 || step > max-min+1) throw new Error('Invalid cron step');
    return (value-min)%step === 0;
  }
  if (!/^\d+$/.test(field)) throw new Error('Unsupported cron field');
  const n = Number(field);
  if (n < min || n > max) throw new Error('Invalid cron field');
  return value === n;
}
export function matches(schedule, date) {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error('Invalid cron schedule');
  // Current Vercel inventory never constrains both day-of-month and day-of-week.
  if (fields[2] !== '*' && fields[4] !== '*') throw new Error('Ambiguous day constraint');
  const values = [date.getUTCMinutes(), date.getUTCHours(), date.getUTCDate(), date.getUTCMonth()+1, date.getUTCDay()];
  return fields.map((f,i)=>fieldMatches(f,values[i],...scheduleFields[i])).every(Boolean);
}
export function loadJobs() {
  const { crons } = JSON.parse(readFileSync(new URL('../vercel.json',import.meta.url),'utf8'));
  const seen = new Set();
  for (const job of crons) {
    if (!/^\/api\/cron\/[a-z0-9-]+$/.test(job.path) || seen.has(job.path)) throw new Error('Invalid or duplicate cron path');
    seen.add(job.path);
    matches(job.schedule,new Date());
  }
  return crons;
}
export function validateOrigin(input) {
  const url = new URL(input);
  const railwayHost = /^[a-z0-9-]+\.railway\.internal$/.test(url.hostname);
  const railwayPublic = /^[a-z0-9-]+\.up\.railway\.app$/.test(url.hostname);
  if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
    !((railwayHost && url.protocol === 'http:') || (railwayPublic && url.protocol === 'https:'))) throw new Error('Cron target must be a Railway service origin');
  return url.origin;
}
export async function runWorker(env=process.env) {
  if (env.GARCILOGA_RAILWAY_CRON_ENABLED !== '1') {
    console.log('Railway cron disabled; no jobs executed');
    return;
  }
  const secret = env.CRON_SECRET;
  if (!secret || secret.length < 32) throw new Error('CRON_SECRET is not configured');
  const origin = validateOrigin(env.GARCILOGA_RAILWAY_CRON_ORIGIN);
  const jobs = loadJobs();
  const running = new Map();
  let lastMinute = Math.floor(Date.now()/60000);
  let stopped = false;
  let timer;
  function stop() {
    stopped = true;
    clearTimeout(timer);
    for (const controller of running.values()) controller.abort();
  }
  process.once('SIGTERM',stop);
  process.once('SIGINT',stop);
  async function dispatch(job) {
    if (running.has(job.path)) {
      console.warn('Cron overlap skipped',job.path);
      return;
    }
    const controller = new AbortController();
    running.set(job.path,controller);
    const deadline=setTimeout(()=>controller.abort(),310000);
    try {
      const response = await fetch(new URL(job.path,origin),{
        method:'GET', headers:{authorization:'Bearer '+secret},
        redirect:'error', cache:'no-store', signal:controller.signal
      });
      await response.body?.cancel();
      (response.ok ? console.log : console.error)('Cron result',job.path,response.status);
    } catch {
      console.error('Cron request failed',job.path);
    } finally {
      clearTimeout(deadline);
      running.delete(job.path);
    }
  }
  function tick() {
    if (stopped) return;
    const now = Date.now(), minute = Math.floor(now/60000);
    if (minute > lastMinute) {
      lastMinute = minute;
      const date=new Date(minute*60000);
      for (const job of jobs) if (matches(job.schedule,date)) void dispatch(job);
    }
    timer=setTimeout(tick,60000-(Date.now()%60000)+100);
  }
  console.log('Railway cron worker started; UTC schedules:',jobs.length);
  tick();
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runWorker().catch(()=>{console.error('Railway cron configuration invalid');process.exitCode=1;});
}
