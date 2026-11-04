export function verifySlackRequest(input:{
  body:string; timestamp:string|null; signature:string|null; secret:string;
  nowSeconds?:number
}):boolean;
export function validSlackChannelId(id:unknown):boolean;
export function allowedSlackCategories(categories:unknown):boolean;
