export function supportTicketPlanHistory(args:{
 historyEnabled:boolean;historyError?:boolean;planAtCreation?:string|null;
 currentPlan?:string|null
}):Readonly<{currentLabel:string;historicalLabel:string|null}>;
