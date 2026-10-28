/** Presentation-only jump to an index in the already-authorized Journey.
 * Strict decimal parsing prevents exponent, float, coercion, or out-of-range jumps.
 * It never fetches unvisited decisions or produces a new route. */
export function recordedTreeJump(input:string,total:number):number|null {
 if(!Number.isSafeInteger(total)||total<=0||typeof input!=='string')return null;
 const value=input.trim();
 if(!/^[0-9]{1,8}$/.test(value))return null;
 const count=Number(value);
 if(!Number.isSafeInteger(count)||count<1||count>total)return null;
 return count-1;
}
