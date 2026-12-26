/**
 * Read-only readiness report for Garciloga's first QA ingestion.
 * A reachable sitemap is not proof that pages were indexed or answered correctly.
 */
export function siteReadinessReport({homepage, sitemap, qaStorageApproved} = {}) {
  const homeReachable = homepage?.reachable === true;
  const homeIndexable = homeReachable && homepage?.indexable === true;
  const manifestReachable = sitemap?.reachable === true;
  const urls = sitemap?.urlCount;
  const manifestTrusted = manifestReachable && Number.isSafeInteger(urls) && urls > 0 && urls <= 1000;
  const storageApproved = qaStorageApproved === true;
  const canReadFromSitemap = homeIndexable && manifestTrusted;
  const canBootstrap = homeIndexable;
  let nextStep = 'verify_homepage';
  if (canReadFromSitemap && storageApproved) nextStep = 'sync_sitemap';
  else if (canBootstrap && storageApproved) nextStep = 'bootstrap_public_homepage';
  else if (canBootstrap) nextStep = 'configure_qa_preview';
  return {
    origin: 'https://garciloga.com',
    status: canReadFromSitemap && storageApproved ? 'ready_for_sitemap' :
      canBootstrap && storageApproved ? 'partial_bootstrap_only' : 'not_ready',
    homepage: {reachable: homeReachable, indexable: homeIndexable},
    sitemap: {reachable: manifestReachable, trusted: manifestTrusted,
      publicUrlsFound: manifestTrusted ? urls : null},
    qaStorageApproved: storageApproved,
    recommendedNextStep: nextStep,
    canSyncSitemap: canReadFromSitemap && storageApproved,
    canBootstrap: canBootstrap && storageApproved,
    fullCoverageVerified: false,
    pagesStoredByThisDiagnostic: 0,
    externalModelUsed: false
  };
}
