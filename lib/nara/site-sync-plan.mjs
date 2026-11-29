/** Pure daily-learning scheduler. Nothing outside allowed Garciloga URLs can enter. */
import {siteUrl} from './site-brain.mjs';

export function planDailySiteSync(discovered,known=[],limit=6,at=new Date()){
  if(!Array.isArray(discovered)||!Array.isArray(known))return [];
  const safe=[...new Set(discovered.map(s=>siteUrl(s)).filter(Boolean))].sort();
  const stored=new Map(known.filter(s=>s&&siteUrl(s.url)).map(s=>[siteUrl(s.url),s]));
  const fresh=[],seen=[];
  for(const url of safe){
    const row=stored.get(url);
    if(!row)fresh.push(url);
    else seen.push({url,checked:Date.parse(row.last_checked_at)||0});
  }
  // Revisit the least recently verified material first, then spread new pages
  // deterministically across days to avoid one broken URL starving all others.
  seen.sort((a,b)=>a.checked-b.checked||a.url.localeCompare(b.url));
  const bounded=Math.min(Math.max(Number.isInteger(limit)?limit:6,1),12);
  const day=Math.max(0,Math.floor(new Date(at).getTime()/86_400_000));
  const rotate=(list,count)=>{
    if(!list.length||count<=0)return [];
    const start=(day*bounded)%list.length;
    return Array.from({length:Math.min(count,list.length)},(_,index)=>list[(start+index)%list.length]);
  };
  // During first ingestion prioritize unseen URLs; after that prioritize ageing.
  const unseenBudget=fresh.length?Math.min(fresh.length,seen.length?bounded-1:bounded):0;
  const chosen=rotate(fresh,unseenBudget);
  for(const item of seen){if(chosen.length>=bounded)break;chosen.push(item.url);}
  if(chosen.length<bounded){for(const url of rotate(fresh,bounded)){if(!chosen.includes(url))chosen.push(url);if(chosen.length>=bounded)break;}}
  return chosen;
}
