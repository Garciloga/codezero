export type SiteCoverage = {
  source:'https://garciloga.com';sitemapVerified:boolean;
  publicPagesDiscovered:number;freshPages:number;
  missingPages:number;stalePages:number;outOfManifestPages:number;
  coveragePercent:number|null;complete:boolean;sampleMissing:string[];
  sampleStale:string[];checkedAt:string;
};
export declare function auditSiteCoverage(
  sitemapUrls:readonly string[],
  storedRows:readonly {url:string;last_checked_at:string|null;content_sha256:string|null}[],
  options?:{at?:Date;maxAgeDays?:number;sitemapVerified?:boolean}
):SiteCoverage;
