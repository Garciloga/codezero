export type SiteTopicStatus = {
  id:string;label:string;status:'mentioned'|'not_documented';
  pagesMentioning:number;sourceUrls:string[];
  verifiedFeature:false;verifiedAnswerQuality:false;
};
export declare const SITE_TOPIC_CATALOG:readonly {id:string;label:string;patterns:readonly string[]}[];
export declare function auditSiteTopics(
  pages:readonly {url:string;title:string;text:string;checkedAt?:string}[],
  options?:{at?:Date;maxAgeDays?:number}
):SiteTopicStatus[];
