/** Canonical identity emitted by lib/detroid/engine.ts for a triggered
 * observed effect: cause decision ordinal + '-' + zero-based effect index.
 * Pure UI boundary validation, not a source of causality or permissions. */
const KEY=/^([1-9]\d*)-(0|[1-9]\d*)$/;
export function validCausalEffectId(
  value:unknown,causeSequence:unknown,seen:ReadonlySet<string>,
):value is string{
 if(typeof value!=='string'||value.length>100||
    !Number.isSafeInteger(causeSequence)||(causeSequence as number)<1||
    seen.has(value))return false;
 const match=KEY.exec(value);
 if(!match)return false;
 const cause=Number(match[1]),index=Number(match[2]);
 return Number.isSafeInteger(cause)&&Number.isSafeInteger(index)&&
   cause===causeSequence;
}
