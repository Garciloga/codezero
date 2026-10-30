import {createHmac,timingSafeEqual} from 'node:crypto';

/** Slack signs the exact raw request body: v0:<timestamp>:<body>. */
export function verifySlackRequest({body,timestamp,signature,secret,nowSeconds=Math.floor(Date.now()/1000)}) {
  if (typeof secret !== 'string' || secret.length < 16 ||
      typeof body !== 'string' || typeof timestamp !== 'string' ||
      !/^\d{10}$/.test(timestamp) || !/^v0=[a-f0-9]{64}$/.test(signature ?? '') ||
      !Number.isFinite(nowSeconds) || Math.abs(nowSeconds-Number(timestamp))>300) return false;
  const expected='v0='+createHmac('sha256',secret).update('v0:'+timestamp+':'+body,'utf8').digest('hex');
  return timingSafeEqual(Buffer.from(expected),Buffer.from(signature));
}
export function validSlackChannelId(id) {
  return typeof id === 'string' && /^[CG][A-Z0-9]{8,31}$/.test(id);
}
export function allowedSlackCategories(categories) {
  const allowed=new Set(['assignment','certification','ticket','weekly','recognition']);
  return Array.isArray(categories) && categories.length<=allowed.size &&
    categories.every(x=>allowed.has(x)) && new Set(categories).size===categories.length;
}
