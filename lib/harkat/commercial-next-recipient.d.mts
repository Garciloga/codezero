export function nextCommercialRecipient<T extends {account_id:string;email:string}>(eligible:T[],accounts:Array<{id:string;stage:string}>,reservedEmails?:string[]):T|null;
