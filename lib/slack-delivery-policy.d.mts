export function canDeliverSlackAssignment(connection:unknown,job:unknown):boolean;
export function slackAssignmentMessage(org:string,appUrl:string):string;
export function slackRetrySeconds(message:string,attempt:number):number;
export function slackPermanentError(message:string):boolean;
