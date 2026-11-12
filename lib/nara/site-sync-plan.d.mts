export declare function planDailySiteSync(
  discovered:readonly string[],
  known:readonly {url:string;last_checked_at:string|null}[],
  limit?:number,at?:Date|string
):string[];
