// Share concurrent reads among multiple visible notification bells.
// A request is never cached after settlement, and the key includes user + locale.
const inFlight = new Map();
export function requestNotificationFeed(key, load=fetch) {
  if(typeof key!=='string'||!key) return Promise.reject(Error('NOTIFICATIONS_KEY_REQUIRED'));
  const running=inFlight.get(key);
  if(running)return running;
  const task=Promise.resolve()
    .then(()=>load('/api/notifications',{cache:'no-store'}))
    .then(async response=>{
      if(!response.ok)throw Error('NOTIFICATIONS_UNAVAILABLE');
      return response.json();
    });
  inFlight.set(key,task);
  const release=()=>{if(inFlight.get(key)===task)inFlight.delete(key);};
  void task.then(release,release);
  return task;
}
