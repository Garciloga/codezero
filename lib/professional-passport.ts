/** Status describes evidence, never treats course completion as demonstrated skill. */
export function passportStatus(level:number,count:number){
  if(Number.isInteger(level)&&level>=3&&level<=4&&Number.isInteger(count)&&count>=3)return {key:'demonstrated',label:'Demostrada'} as const;
  if(Number.isInteger(count)&&count>0)return {key:'practiced',label:'En práctica'} as const;
  return {key:'developing',label:'Por desarrollar'} as const;
}
