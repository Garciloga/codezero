/** Fail-closed state of a server-validated visual projection.
 * A prior snapshot must never be serialized as a new unknown state.
 * This does not authenticate or grant access to any resource. */
export function publicViewKind<const K extends string>(
  view:unknown, statuses:readonly K[],
):'ready'|K|'denied'{
  try{
    if(!view||typeof view!=='object'||Array.isArray(view)||
       Object.getPrototypeOf(view)!==Object.prototype||
       !Object.hasOwn(view,'kind'))return 'denied';
    const kind=(view as {kind?:unknown}).kind;
    if(kind==='ready')return 'ready';
    return typeof kind==='string'&&statuses.includes(kind as K)?kind as K:'denied';
  }catch{
    return 'denied';
  }
}
