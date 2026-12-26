import {timingSafeEqual} from 'node:crypto';

/**
 * Vercel Cron sends Authorization: Bearer <CRON_SECRET> verbatim.
 * This module does not expose the expected secret or support a bypass by UA.
 */
export function authenticatedSiteLearnCron(header,secret){
  if(typeof secret!=='string'||secret.length<32||typeof header!=='string'||!header.startsWith('Bearer '))return false;
  const provided=Buffer.from(header.slice(7),'utf8');
  const expected=Buffer.from(secret,'utf8');
  return provided.length===expected.length&&timingSafeEqual(provided,expected);
}
