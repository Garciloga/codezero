import type {SiteDocument} from './site-brain.mjs';
export type SiteCrawlerOptions = {
  fetcher?:typeof fetch;timeoutMs?:number;maxPages?:number;
  seedUrls?:string[];followLinks?:boolean;
};
export type SiteReadOptions = {fetcher?:typeof fetch;timeoutMs?:number;maxBytes?:number};
export type SiteScan={
  source:string;scanned:number;indexed:number;exhausted:boolean;truncated:boolean;
  failures:{url:string;reason:string}[];
  skipped:{url:string;reason:string}[];
  pages:(SiteDocument&{hash:string})[];
};
export declare function readSiteResource(url:string,options?:SiteReadOptions):Promise<{
  text:string;contentType:string;finalUrl:string
}>;
export declare function discoverSitePages(options?:SiteReadOptions&{strict?:boolean}):Promise<string[]>;
export declare function crawlSite(options?:SiteCrawlerOptions):Promise<SiteScan>;
export declare function reconcileSnapshot(previous:{
  pages?:Array<SiteDocument&{hash:string;firstSeen?:string;changedAt?:string}>
}|null,scan:SiteScan,at?:string):{
  schema:number;source:string;generatedAt:string;complete:boolean;
  coverage:{scanned:number;indexed:number;failed:number;truncated:boolean};
  failures:{url:string;reason:string}[];
  skipped:{url:string;reason:string}[];
  pages:Array<SiteDocument&{hash:string;firstSeen:string;changedAt:string;checkedAt:string}>;
};
