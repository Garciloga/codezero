/**
 * Deterministic source retirement policy. Public pages must stop being
 * answerable when their source is conclusively non-public or unavailable.
 * Transient network errors never qualify as proof that a page is gone.
 */
import {siteUrl} from './site-brain.mjs';
const RETIRE_REASONS=new Set([
  'NO_INDEXABLE_PUBLIC_MAIN','PUBLIC_SOURCE_REDIRECTED',
  'SOURCE_GONE','NON_PUBLIC_DOCUMENT'
]);
export function retiredSourceUrls(scan){
  if(!scan||!Array.isArray(scan.skipped))return [];
  return [...new Set(scan.skipped
    .filter(entry=>entry&&RETIRE_REASONS.has(entry.reason)
      &&typeof entry.url==='string'&&siteUrl(entry.url)===entry.url)
    .map(entry=>entry.url))].slice(0,8);
}
