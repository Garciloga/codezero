/** Pure site-learning scheduler. Only allowed sitemap URLs can enter. */
import {siteUrl} from '../../lib/nara/site-brain.mjs';

// V14 temporary recheck request; never writes timestamps or content.
const PRIORITY=Object.freeze({
  "requestedAt": "2026-11-28T00:00:00Z",
  "expiresAt": "2026-12-06T00:00:00Z",
  "urls": [
    "https://garciloga.com/guias/panel-principal",
    "https://garciloga.com/guias/politicas-time-off",
    "https://garciloga.com/guias/registrar-asistencia",
    "https://garciloga.com/guias/simulador-prisma"
  ]
});

export function planDailySiteSync(discovered,known=[],limit=6,at=new Date()){
  if(!Array.isArray(discovered)||!Array.isArray(known))return [];
  const safe=[...new Set(discovered.map(s=>siteUrl(s)).filter(Boolean))].sort();
  const parsedAt=new Date(at).getTime(),now=Number.isFinite(parsedAt)?parsedAt:0;
  const hour=Math.max(0,Math.floor(now/3600000));
  const bounded=Math.min(Math.max(Number.isInteger(limit)?limit:6,1),12);
  const stored=new Map();
  for(const row of known){const url=row&&siteUrl(row.url);if(!url)continue;const checked=Date.parse(row.last_checked_at);const value=Number.isFinite(checked)&&checked<=now?checked:0;if(!stored.has(url)||stored.get(url)<value)stored.set(url,value);}
  const unseen=safe.filter(url=>!stored.has(url)),seen=safe.filter(url=>stored.has(url)).map(url=>({url,checked:stored.get(url)})).sort((a,b)=>a.checked-b.checked||a.url.localeCompare(b.url));
  const chosen=[],add=url=>{if(url&&chosen.length<bounded&&!chosen.includes(url))chosen.push(url);};
  const rotate=list=>{if(!list.length)return [];const start=hour%list.length;return [...list.slice(start),...list.slice(0,start)];};
  // A temporary review request, constrained to public URLs in the sitemap.
  // A successful crawl clears priority; it does not certify FAQ equivalence.
  const cutoff=Date.parse(PRIORITY.requestedAt),expires=Date.parse(PRIORITY.expiresAt);
  if(now>=cutoff&&now<expires){
    const pending=PRIORITY.urls.filter(url=>safe.includes(url)&&(!stored.has(url)||stored.get(url)<cutoff));
    const budget=bounded===1?1:Math.min(2,bounded-1);
    for(const url of rotate(pending).slice(0,budget))add(url);
  }
  // Balance discovery and previously indexed content.
  const newBudget=seen.length?Math.min(2,Math.max(0,bounded-chosen.length-1)):bounded-chosen.length;
  for(const url of rotate(unseen.filter(u=>!chosen.includes(u))).slice(0,newBudget))add(url);
  let remaining=seen.filter(s=>!chosen.includes(s.url));
  if(remaining.length)add(remaining[0].url);
  remaining=remaining.filter(s=>!chosen.includes(s.url));
  const stale=remaining.filter(s=>now-s.checked>=86400000);
  for(const s of rotate(stale.length?stale:remaining))add(s.url);
  for(const s of remaining)add(s.url);
  for(const url of rotate(unseen))add(url);
  return chosen;
}
