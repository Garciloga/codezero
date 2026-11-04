import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto';
function key(env=process.env) {
  const hex=env.SLACK_ENCRYPTION_KEY ?? '';
  if(!/^[a-fA-F0-9]{64}$/.test(hex))throw Error('SLACK_ENCRYPTION_NOT_CONFIGURED');
  return Buffer.from(hex,'hex');
}
export function encryptSlackSecret(value,env=process.env) {
  if(typeof value!=='string'||!value||value.length>8192)throw Error('INVALID_SLACK_SECRET');
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key(env),iv);
  const encrypted=Buffer.concat([cipher.update(value,'utf8'),cipher.final()]);
  return [iv,cipher.getAuthTag(),encrypted].map(v=>v.toString('base64url')).join('.');
}
export function decryptSlackSecret(serialized,env=process.env) {
  if(typeof serialized!=='string'||serialized.length>15000||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(serialized))
    throw Error('INVALID_SLACK_CIPHERTEXT');
  const [iv,tag,payload]=serialized.split('.').map(v=>Buffer.from(v,'base64url'));
  if(iv.length!==12||tag.length!==16||payload.length===0)throw Error('INVALID_SLACK_CIPHERTEXT');
  const decipher=createDecipheriv('aes-256-gcm',key(env),iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload),decipher.final()]).toString('utf8');
}
export function hashSlackState(state) {
  if(typeof state!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(state))throw Error('INVALID_SLACK_STATE');
  return createHash('sha256').update(state).digest('hex');
}
