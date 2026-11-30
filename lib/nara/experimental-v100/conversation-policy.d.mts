import type {SiteDocument} from '../site-brain.mjs';
export declare function safeQuestion(q:unknown):q is string;
export declare function questionKey(q:string):string;
export declare function freshPublicPages(rows:unknown,now?:number):SiteDocument[];
export declare function withTopic(question:string,topic?:{title:string;url:string}|null):string;
export declare function verifiedSource(pages:readonly SiteDocument[],url:unknown):url is string;
export declare function currentMemory(row:{expires_at?:unknown;source_url?:unknown}|null|undefined,now?:number):boolean;
