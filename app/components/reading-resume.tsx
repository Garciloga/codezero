import Link from 'next/link';
import {createServerSupabase} from '../../lib/supabase-server';
import {localeContext} from '../../lib/localization/server';
import {readingCopyFor} from '../../lib/localization/reading-checkpoint';
export default async function ReadingResume({userId}:{userId:string}){
 const supabase=await createServerSupabase(),{locale}=await localeContext(),t=readingCopyFor(locale);
 const r=await supabase.from('academic_lesson_checkpoints').select('lesson_id,reading_percent').eq('user_id',userId).order('last_opened_at',{ascending:false}).limit(1).maybeSingle();
 if(r.error)return <p role="status" className="muted">{t.unavailable}</p>;
 if(!r.data)return null;
 const lesson=await supabase.from('lessons').select('slug,title,level_id').eq('id',r.data.lesson_id).eq('status','published').maybeSingle();
 if(!lesson.data)return null;
 const level=await supabase.from('levels').select('level_number').eq('id',lesson.data.level_id).eq('status','published').maybeSingle();
 if(!level.data)return null;
 return <section className="card"><h2>{t.resume}</h2><p translate="no">{lesson.data.title}</p><p>{t.label}: {r.data.reading_percent}%</p><Link prefetch={false} className="btn secondary" href={`/learn/${level.data.level_number}/${lesson.data.slug}`}>{t.resume}</Link></section>;
}
