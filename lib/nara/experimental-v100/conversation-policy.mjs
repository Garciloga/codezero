import {createHash} from 'node:crypto';
import {siteUrl,normalizeText} from '../site-brain.mjs';
import {assessNaraInput} from '../../nara-input-safety.mjs';
import {publicOnlyQuestionSafe} from '../site-question-scope.mjs';
export const safeQuestion=q=>typeof q==='string'&&assessNaraInput(q).allowed&&publicOnlyQuestionSafe(q);
export const questionKey=q=>createHash('sha256').update(normalizeText(q)).digest('hex');
export function freshPublicPages(rows,now=Date.now()){
 if(!Array.isArray(rows))return [];
 return rows.filter(r=>r&&typeof r.source_url==='string'&&siteUrl(r.source_url)===r.source_url&&typeof r.source_title==='string'&&typeof r.source_text==='string'&&r.source_text.length>0&&typeof r.source_checked_at==='string'&&Number.isFinite(Date.parse(r.source_checked_at))&&Date.parse(r.source_checked_at)<=now&&Date.parse(r.source_checked_at)>=now-30*86400000).slice(0,40).map(r=>({url:r.source_url,title:r.source_title,text:r.source_text}));
}
export function withTopic(question,topic){
 if(!safeQuestion(question)||!topic||typeof topic.title!=='string'||siteUrl(topic.url)!==topic.url)return question;
 const joined=question+' — '+topic.title.slice(0,100);
 return joined.length<=280&&safeQuestion(joined)?joined:question;
}
export function verifiedSource(pages,url){
 return typeof url==='string'&&siteUrl(url)===url&&pages.some(p=>p.url===url);
}
export function currentMemory(row,now=Date.now()){
 return !!row&&typeof row.expires_at==='string'&&Date.parse(row.expires_at)>now&&siteUrl(row.source_url)===row.source_url;
}
