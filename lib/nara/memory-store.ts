import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {approvedSiteLearningStorage} from './site-storage-guard.mjs';
import {summarizeFeedback,summarizeGaps,summarizeIndex} from './self-knowledge.mjs';
import type {ConocimientoPropio} from './brain.ts';
import type {MemoryReason} from './question-memory.mjs';

/**
 * Persistence for what Nara learns, in Garciloga's own Supabase only.
 * Every method is best-effort: if the migration is not applied yet, the storage
 * is not the approved project or a call fails, Nara still answers and nothing throws.
 * It stores no user id, tenant, raw question or timestamp finer than a day.
 */
export interface NaraMemoryStore{
  saveQuestion(text:string,reason:MemoryReason):Promise<boolean>;
  saveVote(source:string,helpful:boolean):Promise<boolean>;
  readSelfKnowledge():Promise<ConocimientoPropio|null>;
}

export function supabaseMemoryStore(db:Pick<SupabaseClient,'rpc'|'from'>):NaraMemoryStore{
  const allowed=()=>approvedSiteLearningStorage();
  return {
    async saveQuestion(text,reason){
      if(!allowed())return false;
      try{
        const {error}=await db.rpc('nara_record_unanswered',{p_text:text,p_reason:reason});
        return !error;
      }catch{return false;}
    },
    async saveVote(source,helpful){
      if(!allowed())return false;
      try{
        const {error}=await db.rpc('nara_record_vote',{p_source_url:source,p_helpful:helpful});
        return !error;
      }catch{return false;}
    },
    async readSelfKnowledge(){
      try{
        const since=new Date(Date.now()-90*86_400_000).toISOString().slice(0,10);
        const [pages,votes,gaps]=await Promise.all([
          db.from('nara_site_pages').select('url,title,last_checked_at').order('url').limit(1000),
          db.from('nara_source_votes').select('vote_day,helpful_count,not_helpful_count').gte('vote_day',since).limit(5000),
          db.from('nara_question_memory').select('question_text,times_asked').gte('times_asked',3).order('times_asked',{ascending:false}).limit(20)
        ]);
        if(pages.error||!Array.isArray(pages.data))return null;
        // Votes and gaps are optional: before the migration is applied they are simply empty.
        return {
          index:summarizeIndex(pages.data),
          feedback:summarizeFeedback(votes.error?[]:votes.data),
          gaps:summarizeGaps(gaps.error?[]:gaps.data)
        };
      }catch{return null;}
    }
  };
}
