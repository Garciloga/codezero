/** Compare validated UTC ISO timestamps without losing 4–6 digit fractions.
 * Date.parse()/Date stores milliseconds, not microseconds.
 * Callers still validate timestamps and snapshot permissions at their own boundary.
 */
const UTC_TIMESTAMP = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?Z$/;
export function normalizedUtcMicros(value:string):string{
 const match=UTC_TIMESTAMP.exec(value);
 if(!match)throw Error('INVALID_UTC_TIMESTAMP');
 return `${match[1]}.${(match[2]??'').padEnd(6,'0')}Z`;
}
export function utcBefore(a:string,b:string):boolean{
 return normalizedUtcMicros(a)<normalizedUtcMicros(b);
}
export function utcAfter(a:string,b:string):boolean{
 return normalizedUtcMicros(a)>normalizedUtcMicros(b);
}
