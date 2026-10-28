export type DiscountAuthoringInput={
 requestId:string;scope:'user'|'team';plan:'starter'|'pro';percentOff:number;
 userId:string|null;organizationId:string|null;couponId:string;
 startsAt:string;expiresAt:string|null;maxRedemptions:number|null
};
export function parseDiscountAuthoringInput(value:unknown,now?:string):Readonly<DiscountAuthoringInput>;