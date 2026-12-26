/** Strict opt-in local-only disposable PostgreSQL target. Never call a remote server. */
export function disposablePostgresTarget(url,confirmation){
 if(confirmation!=='1')throw Error('DISPOSABLE_CONFIRMATION_REQUIRED');
 if(typeof url!=='string'||url.length>512)throw Error('DISPOSABLE_DATABASE_REQUIRED');
 let parsed;
 try{parsed=new URL(url);}catch{throw Error('INVALID_POSTGRES_URL');}
 if(!['postgres:','postgresql:'].includes(parsed.protocol)||
    !['localhost','127.0.0.1','[::1]'].includes(parsed.hostname.toLowerCase())||
    parsed.search||parsed.hash||!parsed.username||!parsed.password)
  throw Error('DISPOSABLE_LOCAL_ONLY');
 let database;
 try{database=decodeURIComponent(parsed.pathname.slice(1));}
 catch{throw Error('INVALID_DATABASE_NAME');}
 if(!/^garciloga_p0_disposable_[a-z0-9_]{6,40}$/.test(database))
  throw Error('DISPOSABLE_DATABASE_NAME_REQUIRED');
 const port=parsed.port?Number(parsed.port):5432;
 if(!Number.isInteger(port)||port<1||port>65535)
  throw Error('INVALID_POSTGRES_PORT');
 return Object.freeze({
  host:parsed.hostname==='[::1]'?'::1':parsed.hostname,
  port:String(port),
  username:decodeURIComponent(parsed.username),
  password:decodeURIComponent(parsed.password),
  database
 });
}
