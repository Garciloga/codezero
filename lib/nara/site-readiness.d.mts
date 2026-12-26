export type NaraSiteReadiness={
  origin:'https://garciloga.com';
  status:'ready_for_sitemap'|'partial_bootstrap_only'|'not_ready';
  homepage:{reachable:boolean;indexable:boolean};
  sitemap:{reachable:boolean;trusted:boolean;publicUrlsFound:number|null};
  qaStorageApproved:boolean;
  recommendedNextStep:'verify_homepage'|'sync_sitemap'|'bootstrap_public_homepage'|'configure_qa_preview';
  canSyncSitemap:boolean;canBootstrap:boolean;fullCoverageVerified:false;
  pagesStoredByThisDiagnostic:0;externalModelUsed:false;
};
export declare function siteReadinessReport(value?:{
  homepage?:{reachable?:boolean;indexable?:boolean};
  sitemap?:{reachable?:boolean;urlCount?:number};
  qaStorageApproved?:boolean
}):NaraSiteReadiness;
