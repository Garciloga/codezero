/**
 * Reto semanal y liga por equipos. Contrato puro: activación, inicio de semana (CDMX) y ranking.
 * Compara equipos por tasa de participación, nunca personas; equipos de menos de 5 no aparecen.
 */
export const weeklyLeagueEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_WEEKLY_LEAGUE==="1";
export const LEAGUE_MIN_TEAM=5;
export type LeagueRow={team_id:string;team_name:string;members:number;week_participants:number;season_participants:number;season_completions:number};
export type RankedTeam=LeagueRow&{rank:number;weekRate:number;seasonRate:number};
/** Monday 00:00 in Mexico City (UTC-6, no DST since 2022) as an ISO instant. */
export function weekStartMexicoCity(now=new Date()){
 const local=new Date(now.getTime()-6*3600000),day=(local.getUTCDay()+6)%7;
 const monday=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()-day);
 return new Date(monday+6*3600000).toISOString();
}
const rate=(n:number,d:number)=>d>0?Math.round(n/d*100):0;
/** Ranks by this week's participation, then season participation; ties share a rank. */
export function rankTeams(rows:readonly LeagueRow[]):RankedTeam[]{
 const scored=rows.filter(r=>r.members>=LEAGUE_MIN_TEAM).map(r=>({...r,weekRate:rate(r.week_participants,r.members),seasonRate:rate(r.season_participants,r.members)}))
  .sort((a,b)=>b.weekRate-a.weekRate||b.seasonRate-a.seasonRate||a.team_name.localeCompare(b.team_name,"es"));
 let rank=0;
 return scored.map((r,i)=>{if(i===0||r.weekRate!==scored[i-1].weekRate||r.seasonRate!==scored[i-1].seasonRate)rank=i+1;return {...r,rank};});
}
