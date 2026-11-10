// Share concurrent reads among multiple visible notification bells.
// A request is never cached after settlement, and the key includes user + locale.
const inFlight = new Map();
export function requestNotificationFeed(key, load=fetch, timeoutMs=12_000) {
  if(typeof key!=='string'||!key) return Promise.reject(Error('NOTIFICATIONS_KEY_REQUIRED'));
  const running=inFlight.get(key);
  if(running)return running;
  const controller=new AbortController();
  let timeoutId;
  // A request that hangs must never block the next navigation's retry.
  const timeout=new Promise((_,reject)=>{
    timeoutId=setTimeout(()=>{
      controller.abort();
      reject(Error('NOTIFICATIONS_TIMEOUT'));
    },timeoutMs);
  });
  const read=Promise.resolve()
    .then(()=>load('/api/notifications',{cache:'no-store',signal:controller.signal}))
    .then(async response=>{
      if(!response.ok)throw Error('NOTIFICATIONS_UNAVAILABLE');
      return response.json();
    });
  const task=Promise.race([read,timeout]);
  inFlight.set(key,task);
  const release=()=>{
    clearTimeout(timeoutId);
    if(inFlight.get(key)===task)inFlight.delete(key);
  };
  void task.then(release,release);
  return task;
}
