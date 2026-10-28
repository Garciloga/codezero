/** Validate the redacted, descriptive comparison deltas from Frente 1.
 * This is a pure shape check, not authorization or a new decision engine. */
export type ComparedSide = {
  sequence:number; choice:string; confidenceDeclared:number;
  assistance:'guided'|'independent';
};
export type DescriptiveDifferences = {
  choiceChanged:boolean|null;reasonChanged:boolean|null;
  confidenceDelta:number|null;sequenceDelta:number|null;
  assistanceChanged:boolean|null;
};
const FIELDS = ['choiceChanged','reasonChanged','confidenceDelta','sequenceDelta','assistanceChanged'] as const;
export function validPresentationDifferences(value:unknown,left:ComparedSide|null,right:ComparedSide|null):value is DescriptiveDifferences {
  if(!value||typeof value!=='object'||Array.isArray(value))return false;
  const fields=Object.keys(value);
  if(fields.length!==FIELDS.length||fields.some(key=>!FIELDS.includes(key as typeof FIELDS[number])))return false;
  const diff=value as Record<string,unknown>;
  if(!left||!right)return FIELDS.every(key=>diff[key]===null);
  return diff.choiceChanged===(left.choice!==right.choice) &&
    typeof diff.reasonChanged==='boolean' &&
    Number.isFinite(diff.confidenceDelta) &&
    Math.abs((right.confidenceDeclared-left.confidenceDeclared)-(diff.confidenceDelta as number))<1e-8 &&
    diff.sequenceDelta===right.sequence-left.sequence &&
    diff.assistanceChanged===(left.assistance!==right.assistance);
}
