import base from './playwright.release.config.mjs';
// Review scope: desktop + Android emulation, synthetic sessions, no iOS project.
const executablePath=process.env.CODEZERO_BROWSER_EXECUTABLE;
export default {
 ...base, testMatch: ['authenticated.spec.mjs', 'nara-handoff.spec.mjs'],
 outputDir: 'reports/remaining-qa/browser-artifacts',
 reporter: [['list'], ['json', {outputFile:'reports/remaining-qa/authenticated-e2e.json'}]],
 projects: base.projects.filter(p => ['desktop','android'].includes(p.name)).map(p => ({...p,
  use:{...p.use,launchOptions:{...(executablePath?{executablePath}:{}),args:['--no-sandbox','--disable-dev-shm-usage']}}
 })),
};
